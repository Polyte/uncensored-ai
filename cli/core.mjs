import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function isPathInside(root, target) {
    const relative = path.relative(path.resolve(root), path.resolve(target));
    return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function existingAncestor(candidate) {
    let current = candidate;
    while (!fs.existsSync(current)) {
        const parent = path.dirname(current);
        if (parent === current) return current;
        current = parent;
    }
    return current;
}

export function resolveWorkspacePath(root, input, { allowMissing = false } = {}) {
    if (typeof input !== 'string' || !input.trim()) throw new Error('A file path is required.');
    const workspace = fs.realpathSync.native(path.resolve(root));
    const target = path.resolve(workspace, input);
    if (!isPathInside(workspace, target)) throw new Error('Path is outside the selected workspace.');

    const ancestor = existingAncestor(target);
    const realAncestor = fs.realpathSync.native(ancestor);
    if (!isPathInside(workspace, realAncestor)) throw new Error('Path resolves through a symlink outside the selected workspace.');
    if (!allowMissing && !fs.existsSync(target)) throw new Error(`File not found: ${target}`);

    if (fs.existsSync(target)) {
        const realTarget = fs.realpathSync.native(target);
        if (!isPathInside(workspace, realTarget)) throw new Error('Path resolves through a symlink outside the selected workspace.');
        return realTarget;
    }
    return target;
}

export function resolveWorkspacePathInRoots(roots, input, { allowMissing = false, base } = {}) {
    if (typeof input !== 'string' || !input.trim()) throw new Error('A file path is required.');
    const target = path.resolve(base ?? roots[0], input);
    if (roots.length === 1) return resolveWorkspacePath(roots[0], target, { allowMissing });
    for (const root of roots) {
        if (isPathInside(root, target)) return resolveWorkspacePath(root, target, { allowMissing });
    }
    throw new Error('Path is outside the available workspaces.');
}

// Long agent runs accumulate large tool outputs. Truncate older tool/assistant
// content (never the system prompt or the current turn) so the loop can keep
// going without hitting the model's context limit. Message structure and
// tool_call ids are preserved so the API protocol stays valid.
export function compactAgentMessages(messages, maxChars = 120000) {
    const size = (message) => (typeof message.content === 'string' ? message.content.length : 0);
    let total = messages.reduce((sum, message) => sum + size(message), 0);
    if (total <= maxChars) return messages;
    let lastUser = 0;
    for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'user') { lastUser = i; break; }
    }
    return messages.map((message, index) => {
        if (total <= maxChars || index === 0 || index >= lastUser) return message;
        if ((message.role === 'tool' || message.role === 'assistant') && size(message) > 400) {
            const compacted = { ...message, content: `${message.content.slice(0, 400)}\n…[older output truncated to save context]` };
            total -= size(message) - size(compacted);
            return compacted;
        }
        return message;
    });
}

// Providers cap the tools array (Groq rejects more than 128) and every schema
// is re-sent on each turn, so a large MCP server both breaks the request and
// taxes every response: rea alone ships 263 tools ≈ 320 KB ≈ 80k tokens, while
// this deployment's whole request budget is 8k tokens/minute. Expose a bounded,
// fair slice — small servers stay complete, large ones are truncated. Tools
// whose schema is not sent cannot be called at all (Groq validates names
// against request.tools), so raise the budget only when the tier allows it.
export const PROVIDER_TOOL_LIMIT = 128;
// Measured on this deployment: the base agent request is ~2.7k tokens against
// an 8k tokens/minute tier, and 8 MCP schemas pushed one turn to 8104 (413).
// Default to no MCP schemas; raise this where the provider tier allows it.
export const DEFAULT_MCP_TOOL_BUDGET = Number(process.env.ZEU_AGENT_MCP_TOOLS ?? 0);

export function selectMcpSchemas(schemas, budget = DEFAULT_MCP_TOOL_BUDGET) {
    const all = Array.isArray(schemas) ? schemas : [];
    if (all.length <= budget) return { schemas: all, dropped: 0 };
    const byServer = new Map();
    for (const schema of all) {
        const name = schema?.function?.name || '';
        const server = name.startsWith('mcp__') ? name.slice(5).split('__')[0] : name;
        if (!byServer.has(server)) byServer.set(server, []);
        byServer.get(server).push(schema);
    }
    const groups = [...byServer.values()].sort((a, b) => a.length - b.length);
    const kept = [];
    const deferred = [];
    let remaining = budget;
    for (const list of groups) {
        if (list.length <= remaining) {
            kept.push(...list);
            remaining -= list.length;
        } else {
            deferred.push(list);
        }
    }
    if (deferred.length && remaining > 0) {
        const share = Math.max(1, Math.floor(remaining / deferred.length));
        for (const list of deferred) kept.push(...list.slice(0, share));
    }
    return { schemas: kept, dropped: all.length - kept.length };
}

// Returns a retry delay in ms for transient provider failures, or null when
// the error is not retryable (bad key, bad request, etc.).
export function apiRetryDelayMs(error, attempt) {
    const status = error?.status ?? error?.statusCode;
    const retryable = [408, 429, 500, 502, 503, 504].includes(status)
        || ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNREFUSED'].includes(error?.code)
        || error?.name === 'APIConnectionError' || error?.name === 'APIConnectionTimeoutError';
    if (!retryable) return null;
    const retryAfter = Number(error?.headers?.['retry-after']);
    if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 60000);
    return Math.min(2000 * 2 ** attempt, 30000);
}

export function createSessionStore(workspace, home = os.homedir()) {
    const absoluteWorkspace = path.resolve(workspace);
    const projectId = crypto.createHash('sha256').update(absoluteWorkspace).digest('hex').slice(0, 20);
    const directory = path.join(home, '.zeu-cli', 'projects', projectId);
    const storePath = path.join(directory, 'sessions.json');

    function readStore() {
        try {
            const value = JSON.parse(fs.readFileSync(storePath, 'utf8'));
            if (value?.version === 1 && Array.isArray(value.sessions)) {
                return { version: 1, currentSessionId: value.currentSessionId ?? null, sessions: value.sessions };
            }
        } catch { }
        return { version: 1, currentSessionId: null, sessions: [] };
    }

    function writeStore(store) {
        fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
        const temporary = `${storePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify(store, null, 2), { mode: 0o600 });
        fs.renameSync(temporary, storePath);
    }

    function list() {
        return readStore().sessions
            .map(({ id, name, createdAt, updatedAt, messages }) => ({
                id, name, createdAt, updatedAt, messageCount: Array.isArray(messages) ? messages.length : 0,
            }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    function get(id) {
        const store = readStore();
        const session = store.sessions.find((entry) => entry.id === id);
        if (!session) return null;
        return { ...session, messages: Array.isArray(session.messages) ? session.messages : [] };
    }

    function create(name = 'New session', messages = []) {
        const now = new Date().toISOString();
        const session = {
            id: crypto.randomUUID(),
            name: String(name || 'New session').trim().slice(0, 80) || 'New session',
            createdAt: now,
            updatedAt: now,
            messages: Array.isArray(messages) ? messages : [],
        };
        const store = readStore();
        store.sessions.push(session);
        store.currentSessionId = session.id;
        writeStore(store);
        return session;
    }

    function save(session) {
        const store = readStore();
        const index = store.sessions.findIndex((entry) => entry.id === session.id);
        if (index === -1) return false;
        store.sessions[index] = { ...store.sessions[index], ...session, updatedAt: new Date().toISOString() };
        store.currentSessionId = session.id;
        writeStore(store);
        return true;
    }

    function setCurrent(id) {
        const store = readStore();
        if (!store.sessions.some((entry) => entry.id === id)) return false;
        store.currentSessionId = id;
        writeStore(store);
        return true;
    }

    function current() {
        const store = readStore();
        return store.currentSessionId ? get(store.currentSessionId) : null;
    }

    return { workspace: absoluteWorkspace, projectId, list, get, create, save, setCurrent, current };
}
