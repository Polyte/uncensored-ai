import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SKILL_FILE = 'SKILL.md';
const MAX_SKILL_CHARS = 60000;
const MAX_DESC_CHARS = 200;

export function parseFrontmatter(text) {
    const src = String(text || '');
    if (!src.startsWith('---')) return {};
    const close = src.indexOf('\n---', 3);
    if (close < 0) return {};
    const lines = src.slice(3, close).replace(/^\r?\n/, '').split(/\r?\n/);
    const out = {};
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/u);
        if (!match) continue;
        const key = match[1];
        let value = match[2].trim();
        if (value === '' || /^[|>][+-]?$/.test(value)) {
            const block = [];
            while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) {
                block.push(lines[++i].trim());
            }
            value = block.join(' ');
        }
        value = value.replace(/^["']|["']$/g, '').trim();
        if (key === 'name' || key === 'description') out[key] = value;
    }
    return out;
}

function skillRoots({ workspaceRoot, home }) {
    const roots = [];
    if (workspaceRoot) {
        roots.push(path.join(workspaceRoot, 'skills'));
        roots.push(path.join(workspaceRoot, '.skills'));
    }
    roots.push(path.join(home, '.zeu-cli', 'skills'));
    roots.push(path.join(home, '.qwen', 'skills'));
    return roots;
}

export function discoverSkills({ workspaceRoot, home = os.homedir() } = {}) {
    const byName = new Map();
    for (const root of skillRoots({ workspaceRoot, home })) {
        let entries;
        try {
            entries = fs.readdirSync(root, { withFileTypes: true });
        } catch {
            continue;
        }
        for (const entry of entries) {
            const dir = path.join(root, entry.name);
            try {
                if (!fs.statSync(dir).isDirectory()) continue;
            } catch {
                continue;
            }
            const file = path.join(dir, SKILL_FILE);
            let text;
            try {
                text = fs.readFileSync(file, 'utf-8');
            } catch {
                continue;
            }
            const fm = parseFrontmatter(text);
            const name = (fm.name || entry.name).trim();
            if (!name || byName.has(name)) continue;
            byName.set(name, {
                name,
                description: (fm.description || '').trim(),
                dir: fs.realpathSync(dir),
                file: fs.realpathSync(file),
            });
        }
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function skillIndexText(skills) {
    if (!skills.length) return 'No skills installed.';
    return skills.map((skill) => {
        const desc = skill.description.length > MAX_DESC_CHARS
            ? `${skill.description.slice(0, MAX_DESC_CHARS)}…`
            : skill.description;
        return `- ${skill.name}${desc ? `: ${desc}` : ''}`;
    }).join('\n');
}

function listSkillFiles(dir) {
    const out = [];
    const walk = (rel, depth) => {
        if (depth > 2 || out.length >= 60) return;
        let entries;
        try {
            entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name === SKILL_FILE && rel === '') continue;
            const relPath = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                out.push(`${relPath}/`);
                walk(relPath, depth + 1);
            } else if (entry.isFile()) {
                out.push(relPath);
            }
            if (out.length >= 60) return;
        }
    };
    walk('', 0);
    return out;
}

function readWithinSkill(skill, relFile) {
    const base = skill.dir;
    const target = path.resolve(base, relFile);
    const rel = path.relative(base, target);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
        return { error: '✗ file must stay inside the skill directory' };
    }
    let real;
    try {
        real = fs.realpathSync(target);
    } catch {
        return { error: `✗ Cannot read skill file: ${relFile}` };
    }
    const realRel = path.relative(fs.realpathSync(base), real);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
        return { error: '✗ skill file symlink escapes the skill directory' };
    }
    try {
        return { text: fs.readFileSync(real, 'utf-8') };
    } catch {
        return { error: `✗ Cannot read skill file: ${relFile}` };
    }
}

const SKILL_SCHEMAS = [
    {
        type: 'function',
        function: {
            name: 'list_skills',
            description: 'List installed skills (name + description). Skills are reusable instruction packages for specialized tasks; load one with use_skill when it fits the task.',
            parameters: { type: 'object', properties: {} },
        },
    },
    {
        type: 'function',
        function: {
            name: 'use_skill',
            description: 'Load a skill\'s full guidance (SKILL.md) by name so you can follow it. Optionally pass file to read a bundled reference file relative to the skill directory.',
            parameters: {
                type: 'object',
                properties: {
                    name: { type: 'string', description: 'Skill name from list_skills' },
                    file: { type: 'string', description: 'Optional relative path to a bundled reference file within the skill' },
                },
                required: ['name'],
            },
        },
    },
];

export function makeSkillTools({ workspaceRoot, home = os.homedir() } = {}) {
    const skills = discoverSkills({ workspaceRoot, home });
    const byName = new Map(skills.map((skill) => [skill.name.toLowerCase(), skill]));
    const indexText = skillIndexText(skills);

    async function executeTool(name, args = {}) {
        if (name === 'list_skills') return indexText;
        if (name === 'use_skill') {
            const wanted = String(args.name || '').trim();
            if (!wanted) return '✗ Missing skill name';
            const skill = byName.get(wanted.toLowerCase());
            if (!skill) return `✗ Unknown skill: ${wanted}. Use list_skills to see available skills.`;
            if (args.file) {
                const result = readWithinSkill(skill, String(args.file));
                if (result.error) return result.error;
                const body = result.text.length > MAX_SKILL_CHARS
                    ? `${result.text.slice(0, MAX_SKILL_CHARS)}\n…[truncated]`
                    : result.text;
                return `# ${skill.name} — ${args.file}\n\n${body}`;
            }
            let text;
            try {
                text = fs.readFileSync(skill.file, 'utf-8');
            } catch {
                return `✗ Cannot read skill: ${wanted}`;
            }
            const body = text.length > MAX_SKILL_CHARS
                ? `${text.slice(0, MAX_SKILL_CHARS)}\n…[truncated]`
                : text;
            const files = listSkillFiles(skill.dir);
            const extras = files.length
                ? `\n\nBundled files (read with use_skill name="${skill.name}" file="<path>"):\n${files.join('\n')}`
                : '';
            return body + extras;
        }
        return `✗ Unknown skill tool: ${name}`;
    }

    return {
        skills,
        indexText,
        schemas: SKILL_SCHEMAS,
        names: new Set(SKILL_SCHEMAS.map((schema) => schema.function.name)),
        executeTool,
    };
}
