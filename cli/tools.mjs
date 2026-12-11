import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { isPathInside, resolveWorkspacePath, resolveWorkspacePathInRoots } from './core.mjs';

const execAsync = promisify(exec);

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.next']);

// Device policy: local adb-attached devices only. Block anything that looks like
// unauthorized access, lock-screen/auth bypass, surveillance or exploitation.
const DEVICE_BLOCKLIST = [
    /lock\s?screen/i, /bypass.*(auth|lock|pin|passcode|verify)/i, /(passcode|pin).*bypass/i,
    /stalkerware/i, /keylog/i, /covert/i, /silent.*install/i, /track(ing)?.*(location|without)/i,
    /exploit/i, /root\s+exploit/i, /0day/i, /bypass.*(2fa|otp|captcha)/i,
];

export function isDeviceBlocked(text) {
    return DEVICE_BLOCKLIST.some((p) => p.test(text || ''));
}

// Best-effort denylist for destructive shell commands. Not a sandbox — the
// workspace jail and user confirmation remain the primary controls.
const COMMAND_DENYLIST = [
    [/(^|[;&|]\s*)sudo\b/i, 'sudo'],
    [/(^|[;&|]\s*)su\s/i, 'su'],
    [/\brm\s+(?:-[a-zA-Z]+\s+)+\/(?:\s|\*|$|;)/i, 'rm -rf /'],
    [/\bmkfs(?:\.\w+)?\b/i, 'mkfs'],
    [/\bdd\b[^;&|]*\bof=\/dev\//i, 'dd of=/dev/'],
    [/\b(?:curl|wget)\b[^;&|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/i, 'pipe-to-shell'],
    [/(^|[;&|]\s*)(?:shutdown|reboot|poweroff|halt)\b/i, 'shutdown/reboot'],
    [/\bchmod\s+(?:-[a-zA-Z]+\s+)*0?777\s+\/(?:\s|$|;)/i, 'chmod -R 777 /'],
];

export function deniedCommandReason(command) {
    for (const [pattern, reason] of COMMAND_DENYLIST) {
        if (pattern.test(command)) return reason;
    }
    return null;
}

function globToRegExp(glob) {
    const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`, 'i');
}

export function createCoreTools({ workspaceRoot, workspaceRoots, confirm = async () => false, devicesMode = false }) {
    const rootInputs = workspaceRoots?.length ? workspaceRoots : [workspaceRoot];
    const roots = [...new Set(rootInputs.filter(Boolean).map((root) => fs.realpathSync.native(path.resolve(root))))];
    if (!roots.length) throw new Error('At least one workspace root is required.');
    let activeRoot = roots[0];
    const resolvePath = (input, options = {}) => resolveWorkspacePathInRoots(roots, input, { ...options, base: activeRoot });

    const schemas = [
        {
            type: 'function',
            function: {
                name: 'write_file',
                description: 'Create or overwrite a file at the given absolute or relative path with the exact content provided.',
                parameters: {
                    type: 'object',
                    properties: {
                        path: { type: 'string', description: 'File path to write' },
                        content: { type: 'string', description: 'Exact file content' },
                    },
                    required: ['path', 'content'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'edit_file',
                description: 'Replace an exact string in an existing file. Preferred for targeted fixes. old_string must match the file content exactly (including whitespace) and be unique unless replace_all is true. Use read_file first to get exact content.',
                parameters: {
                    type: 'object',
                    properties: {
                        path: { type: 'string', description: 'File path to edit' },
                        old_string: { type: 'string', description: 'Exact text to replace (must exist in the file)' },
                        new_string: { type: 'string', description: 'Replacement text' },
                        replace_all: { type: 'boolean', description: 'Replace every occurrence (default false; errors if old_string is not unique)' },
                    },
                    required: ['path', 'old_string', 'new_string'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'run_command',
                description: 'Run a shell command in the workspace and return its exit code, stdout and stderr (also on failure). Use for tests, builds, running scripts, git, ls.',
                parameters: {
                    type: 'object',
                    properties: {
                        command: { type: 'string', description: 'Shell command to run' },
                        cwd: { type: 'string', description: 'Working directory (defaults to workspace root)' },
                    },
                    required: ['command'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'read_file',
                description: 'Read the contents of a file.',
                parameters: {
                    type: 'object',
                    properties: { path: { type: 'string', description: 'File path to read' } },
                    required: ['path'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'list_directory',
                description: 'List files and subdirectories with sizes. Skips node_modules, .git, dist and .next. Use to explore the project layout.',
                parameters: {
                    type: 'object',
                    properties: {
                        path: { type: 'string', description: 'Directory path (defaults to workspace root)' },
                        depth: { type: 'integer', description: 'Recursion depth 1-3 (default 1)' },
                    },
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'search_files',
                description: 'Search file contents for a literal string or regex, optionally filtered by a filename glob. Returns file:line:snippet hits. Use to locate code before reading or editing it.',
                parameters: {
                    type: 'object',
                    properties: {
                        pattern: { type: 'string', description: 'Literal text or regular expression to search for (case-insensitive)' },
                        path: { type: 'string', description: 'Directory or file to search (defaults to workspace root)' },
                        glob: { type: 'string', description: 'Filename glob filter, e.g. *.js or test_*.py' },
                        max_results: { type: 'integer', description: 'Maximum hits to return (1-50, default 20)' },
                    },
                    required: ['pattern'],
                },
            },
        },
        {
            type: 'function',
            function: {
                name: 'list_workspaces',
                description: 'List the workspace roots available to the agent and which one is currently active. Use before creating a project in a specific workspace.',
                parameters: { type: 'object', properties: {} },
            },
        },
        {
            type: 'function',
            function: {
                name: 'create_project',
                description: 'Create a new project directory inside one of the available workspaces and make it the active working directory: relative file paths and run_command then resolve inside the new project. Use this to start a new project in any workspace at your disposal.',
                parameters: {
                    type: 'object',
                    properties: {
                        name: { type: 'string', description: 'Project directory name (letters, digits, dot, dash, underscore; no path separators)' },
                        workspace: { type: 'string', description: 'Absolute path of the workspace root to create the project in (from list_workspaces). Defaults to the workspace containing the active directory.' },
                    },
                    required: ['name'],
                },
            },
        },
    ];

    async function executeTool(name, args) {
        switch (name) {
            case 'write_file': {
                let target;
                try { target = resolvePath(args.path, { allowMissing: true }); }
                catch (error) { return `✗ ${error.message}`; }
                const ok = await confirm(`✏️  Write file: ${target} (${args.content?.length ?? 0} chars)`);
                if (!ok) return '✗ Aborted by user: file not written';
                try {
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    target = resolvePath(target, { allowMissing: true });
                    fs.writeFileSync(target, typeof args.content === 'string' ? args.content : '', { mode: 0o600 });
                } catch (error) {
                    return `✗ Could not write file: ${error.message}`;
                }
                return `✔ Wrote ${target}`;
            }
            case 'edit_file': {
                let target;
                try { target = resolvePath(args.path); }
                catch (error) { return `✗ ${error.message}`; }
                const oldString = typeof args.old_string === 'string' ? args.old_string : '';
                const newString = typeof args.new_string === 'string' ? args.new_string : '';
                if (!oldString) return '✗ edit_file requires a non-empty old_string.';
                if (oldString === newString) return '✗ old_string and new_string are identical; nothing to change.';
                let content;
                try { content = fs.readFileSync(target, 'utf-8'); }
                catch (error) { return `✗ Cannot read ${target}: ${error.message}`; }
                const count = content.split(oldString).length - 1;
                if (count === 0) return `✗ old_string not found in ${target}. Read the file and match it exactly, including whitespace.`;
                if (count > 1 && args.replace_all !== true) {
                    return `✗ old_string occurs ${count} times in ${target}. Provide a more specific old_string or set replace_all to true.`;
                }
                const ok = await confirm(`✏️  Edit file: ${target} (${count} replacement${count === 1 ? '' : 's'})`);
                if (!ok) return '✗ Aborted by user: file not edited';
                const index = content.indexOf(oldString);
                const updated = args.replace_all === true
                    ? content.split(oldString).join(newString)
                    : content.slice(0, index) + newString + content.slice(index + oldString.length);
                try { fs.writeFileSync(target, updated, { mode: 0o600 }); }
                catch (error) { return `✗ Could not write file: ${error.message}`; }
                return `✔ Edited ${target} (${count} replacement${count === 1 ? '' : 's'})`;
            }
            case 'run_command': {
                const cmd = String(args.command || '');
                if (!cmd.trim()) return '✗ Missing command.';
                if (!devicesMode && /(adb\s+(-s\s+\S+\s+)?(shell|install|push|pull|reboot|remount)|idevice|libimobile|frida|ssh\s+\S+)/i.test(cmd)) {
                    return '✗ Device/remote commands are disabled. Enable device mode (--devices in the CLI) to use locally-attached device control.';
                }
                if (isDeviceBlocked(cmd)) {
                    return '✗ Refused: that command appears to target unauthorized access, lock/auth bypass, or surveillance. Not allowed.';
                }
                const denied = deniedCommandReason(cmd);
                if (denied) return `✗ Refused: command matches the safety denylist (${denied}).`;
                let cwd;
                try { cwd = resolvePath(args.cwd || '.', { allowMissing: false }); }
                catch (error) { return `✗ ${error.message}`; }
                if (!fs.statSync(cwd).isDirectory()) return '✗ Command working directory must be a directory inside the workspace.';
                const ok = await confirm(`⚡ Run command in ${cwd}: ${cmd}`);
                if (!ok) return '✗ Aborted by user: command not run';
                try {
                    const { stdout, stderr } = await execAsync(cmd, {
                        cwd,
                        timeout: 600000,
                        maxBuffer: 1024 * 1024,
                        env: { ...process.env },
                    });
                    const out = (stdout || '').slice(0, 8000);
                    const err = (stderr || '').slice(0, 2000);
                    return `exit 0\n${out}${err ? '\n[stderr] ' + err : ''}`.trim();
                } catch (e) {
                    const out = (e.stdout || '').toString().slice(0, 8000);
                    const err = (e.stderr || e.message || '').toString().slice(0, 2000);
                    return `✗ Command failed (exit ${e.code ?? e.signal ?? 'error'})\n${out}${err ? '\n[stderr] ' + err : ''}`.trim();
                }
            }
            case 'read_file': {
                let target;
                try {
                    target = resolvePath(args.path);
                    return fs.readFileSync(target, 'utf-8').slice(0, 20000);
                } catch (e) {
                    return `✗ Cannot read ${target ?? args.path}: ${e.message}`;
                }
            }
            case 'list_directory': {
                let root;
                try { root = resolvePath(args.path || '.'); }
                catch (error) { return `✗ ${error.message}`; }
                if (!fs.statSync(root).isDirectory()) return '✗ Not a directory.';
                const depth = Math.min(3, Math.max(1, Number(args.depth) || 1));
                const entries = [];
                function walk(dir, level) {
                    if (entries.length >= 300 || level > depth) return;
                    let items;
                    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
                    items.sort((a, b) => a.name.localeCompare(b.name));
                    for (const item of items) {
                        if (entries.length >= 300) return;
                        if (SKIP_DIRS.has(item.name)) continue;
                        const full = path.join(dir, item.name);
                        const rel = path.relative(root, full);
                        if (item.isDirectory()) {
                            entries.push(`${rel}/ (dir)`);
                            walk(full, level + 1);
                        } else if (item.isFile()) {
                            let size = 0;
                            try { size = fs.statSync(full).size; } catch { }
                            entries.push(`${rel} (${size} bytes)`);
                        }
                    }
                }
                walk(root, 1);
                if (!entries.length) return '(empty directory)';
                return entries.join('\n') + (entries.length >= 300 ? '\n… (truncated at 300 entries)' : '');
            }
            case 'search_files': {
                const pattern = String(args.pattern || '');
                if (!pattern) return '✗ Missing search pattern.';
                if (pattern.length > 500) return '✗ Search pattern too long (max 500 characters).';
                let root;
                try { root = resolvePath(args.path || '.'); }
                catch (error) { return `✗ ${error.message}`; }
                let regex = null;
                try { regex = new RegExp(pattern, 'i'); } catch { }
                const globRegex = args.glob ? globToRegExp(String(args.glob)) : null;
                const maxResults = Math.min(50, Math.max(1, Number(args.max_results) || 20));
                const hits = [];
                function searchFile(full) {
                    let stat;
                    try { stat = fs.statSync(full); } catch { return; }
                    if (!stat.isFile() || stat.size > 1024 * 1024) return;
                    let text;
                    try { text = fs.readFileSync(full, 'utf-8'); } catch { return; }
                    if (text.includes('\u0000')) return;
                    const lines = text.split(/\r?\n/);
                    for (let i = 0; i < lines.length; i++) {
                        const line = lines[i];
                        const matched = regex ? regex.test(line) : line.toLowerCase().includes(pattern.toLowerCase());
                        if (!matched) continue;
                        hits.push(`${path.relative(root, full)}:${i + 1}: ${line.trim().slice(0, 200)}`);
                        if (hits.length >= maxResults) return;
                    }
                }
                function walk(dir) {
                    if (hits.length >= maxResults) return;
                    let items;
                    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
                    for (const item of items) {
                        if (hits.length >= maxResults) return;
                        if (SKIP_DIRS.has(item.name)) continue;
                        const full = path.join(dir, item.name);
                        if (item.isDirectory()) { walk(full); continue; }
                        if (!item.isFile()) continue;
                        if (globRegex && !globRegex.test(item.name)) continue;
                        searchFile(full);
                    }
                }
                if (fs.statSync(root).isDirectory()) walk(root);
                else searchFile(root);
                if (!hits.length) return `No matches for: ${pattern}`;
                return hits.join('\n') + (hits.length >= maxResults ? `\n… (truncated at ${maxResults} hits)` : '');
            }
            case 'list_workspaces': {
                return roots.map((root) => `${root}${root === activeRoot ? ' (active)' : ''}`).join('\n');
            }
            case 'create_project': {
                const name = String(args.name || '').trim();
                if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
                    return '✗ Invalid project name: use letters, digits, dot, dash or underscore, with no path separators.';
                }
                let root = roots.find((candidate) => isPathInside(candidate, activeRoot)) || roots[0];
                if (args.workspace) {
                    const requested = path.resolve(String(args.workspace));
                    root = roots.find((candidate) => candidate === requested);
                    if (!root) return `✗ Unknown workspace: ${args.workspace}. Use list_workspaces to see the available roots.`;
                }
                const target = path.join(root, name);
                if (fs.existsSync(target)) return `✗ ${target} already exists. Work in it directly using absolute paths, or choose another name.`;
                const ok = await confirm(`📁 Create project: ${target}`);
                if (!ok) return '✗ Aborted by user: project not created';
                try {
                    fs.mkdirSync(target, { recursive: true });
                    activeRoot = resolveWorkspacePath(root, target);
                    return `✔ Created project ${activeRoot} — it is now the active working directory for relative paths and commands.`;
                } catch (error) {
                    return `✗ Could not create project: ${error.message}`;
                }
            }
            default:
                return `✗ Unknown tool: ${name}`;
        }
    }

    return { schemas, executeTool, names: new Set(schemas.map((t) => t.function.name)), workspaces: roots };
}
