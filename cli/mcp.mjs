/**
 * MCP (Model Context Protocol) client for the zeu agent.
 *
 * Servers are declared in JSON config (global ~/.zeu-cli/mcp.json and/or a
 * project .mcp.json). Each server's tools are discovered and exposed to the
 * model as OpenAI function tools named `mcp__<server>__<tool>`. Adding a server
 * is consent-gated; non-read-only tool calls are consent-gated too.
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const MCP_PREFIX = 'mcp__';
const SERVER_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const PACKAGE_RE = /^@?[a-z0-9][a-z0-9._/-]*$/i;
const DANGEROUS_COMMAND = /(^|[\s/])(sudo|su|mkfs(\.\w+)?|dd|shutdown|reboot|poweroff|halt)([\s]|$)/i;

export function mcpConfigPaths({ workspaceRoot, home = os.homedir() } = {}) {
    return {
        global: path.join(home, '.zeu-cli', 'mcp.json'),
        project: workspaceRoot ? path.join(workspaceRoot, '.mcp.json') : null,
    };
}

function readConfigFile(file) {
    try {
        if (!file || !fs.existsSync(file)) return {};
        const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
        const servers = data && typeof data.mcpServers === 'object' && data.mcpServers !== null ? data.mcpServers : {};
        const out = {};
        for (const [name, spec] of Object.entries(servers)) {
            if (spec && typeof spec === 'object') out[name] = spec;
        }
        return out;
    } catch {
        return {};
    }
}

function writeConfigFile(file, servers) {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ mcpServers: servers }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
}

export function loadMcpConfig({ workspaceRoot, home = os.homedir() } = {}) {
    const { global, project } = mcpConfigPaths({ workspaceRoot, home });
    const servers = { ...readConfigFile(global), ...readConfigFile(project) };
    return { servers };
}

export function addServerToConfig(name, spec, { workspaceRoot, home = os.homedir(), scope = 'global' } = {}) {
    const { global, project } = mcpConfigPaths({ workspaceRoot, home });
    const file = scope === 'project' && project ? project : global;
    const servers = readConfigFile(file);
    servers[name] = spec;
    writeConfigFile(file, servers);
    return file;
}

export function removeServerFromConfig(name, { workspaceRoot, home = os.homedir() } = {}) {
    const { global, project } = mcpConfigPaths({ workspaceRoot, home });
    let removed = false;
    for (const file of [global, project]) {
        if (!file) continue;
        const servers = readConfigFile(file);
        if (name in servers) {
            delete servers[name];
            writeConfigFile(file, servers);
            removed = true;
        }
    }
    return removed;
}

function sanitizeName(raw) {
    return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

function normalizeSchema(inputSchema) {
    const schema = inputSchema && typeof inputSchema === 'object' ? { ...inputSchema } : {};
    delete schema.$schema;
    if (schema.type !== 'object') schema.type = 'object';
    if (!schema.properties || typeof schema.properties !== 'object') schema.properties = {};
    return schema;
}

function summarizeArgs(args) {
    try {
        return JSON.stringify(args || {}).slice(0, 200);
    } catch {
        return '';
    }
}

function flattenResult(result) {
    const parts = [];
    const content = Array.isArray(result?.content) ? result.content : [];
    for (const item of content) {
        if (item?.type === 'text' && typeof item.text === 'string') parts.push(item.text);
        else if (item?.type === 'image') parts.push('[image content omitted]');
        else if (item?.type === 'resource') parts.push(JSON.stringify(item.resource ?? item).slice(0, 4000));
        else if (item?.type === 'resource_link') parts.push(`[resource link: ${item.uri || ''}]`);
    }
    let text = parts.join('\n').trim();
    if (!text) text = result?.isError ? 'MCP tool returned an error with no message.' : '(no output)';
    if (text.length > 20000) text = text.slice(0, 20000) + '\n…[truncated]';
    return result?.isError ? `✗ ${text}` : text;
}

function makeTransport(spec, workspaceRoot) {
    if (spec.url) {
        const url = new URL(spec.url);
        if (!/^https?:$/.test(url.protocol)) throw new Error('MCP url must be http(s).');
        const headers = spec.headers && typeof spec.headers === 'object' ? spec.headers : {};
        return new StreamableHTTPClientTransport(url, { requestInit: { headers } });
    }
    const command = String(spec.command || '').trim();
    if (!command) throw new Error('MCP stdio server requires a command.');
    if (DANGEROUS_COMMAND.test(command) || /[;&|`$(){}\n\r]/.test(command)) {
        throw new Error('Refused: MCP server command looks unsafe.');
    }
    const args = Array.isArray(spec.args) ? spec.args.map(String) : [];
    // Inherit only the SDK's safe default env (PATH, HOME, …) plus explicit overrides —
    // never the full process.env, so provider keys are not handed to external servers.
    const env = { ...getDefaultEnvironment(), ...(spec.env && typeof spec.env === 'object' ? spec.env : {}) };
    return new StdioClientTransport({ command, args, env, cwd: spec.cwd || workspaceRoot || process.cwd(), stderr: 'ignore' });
}

async function listAllTools(client) {
    const tools = [];
    let cursor;
    do {
        const res = await client.listTools(cursor ? { cursor } : undefined);
        if (Array.isArray(res?.tools)) tools.push(...res.tools);
        cursor = res?.nextCursor;
    } while (cursor);
    return tools;
}

export function specFromArgs(args) {
    const spec = {};
    if (args.package) {
        const pkg = String(args.package).trim();
        if (!PACKAGE_RE.test(pkg)) throw new Error('Invalid npm package name.');
        spec.command = 'npx';
        spec.args = ['-y', pkg, ...(Array.isArray(args.args) ? args.args.map(String) : [])];
    } else if (args.url) {
        spec.url = String(args.url).trim();
        if (args.headers && typeof args.headers === 'object') spec.headers = args.headers;
    } else if (args.command) {
        spec.command = String(args.command).trim();
        if (Array.isArray(args.args)) spec.args = args.args.map(String);
    } else {
        throw new Error('Provide one of: package, command (+args), or url.');
    }
    if (args.env && typeof args.env === 'object') spec.env = args.env;
    if (args.cwd) spec.cwd = String(args.cwd);
    return spec;
}

function describeSpec(spec) {
    if (spec.url) return `url ${spec.url}`;
    return `${spec.command}${Array.isArray(spec.args) && spec.args.length ? ' ' + spec.args.join(' ') : ''}`;
}

const LIST_SCHEMA = {
    type: 'function',
    function: {
        name: 'list_mcp_servers',
        description: 'List configured MCP servers, their connection status, and the tools each provides. MCP tools appear as mcp__<server>__<tool> and can be called directly.',
        parameters: { type: 'object', properties: {} },
    },
};
const ADD_SCHEMA = {
    type: 'function',
    function: {
        name: 'add_mcp_server',
        description: 'Install/configure and connect an MCP server so its tools become available. Provide ONE of: package (an npm package run via npx -y, auto-installed on first use), command (+args) for a local stdio server, or url for a remote Streamable HTTP server. Requires user approval. Persisted to mcp.json config.',
        parameters: {
            type: 'object',
            properties: {
                name: { type: 'string', description: 'Unique server name (letters, digits, dot, dash, underscore)' },
                package: { type: 'string', description: 'npm package to run via npx -y, e.g. @modelcontextprotocol/server-filesystem' },
                command: { type: 'string', description: 'Executable for a local stdio server, e.g. node or npx' },
                args: { type: 'array', items: { type: 'string' }, description: 'Arguments for the command/package' },
                env: { type: 'object', description: 'Extra environment variables for the server (string values)' },
                url: { type: 'string', description: 'http(s) URL of a remote Streamable HTTP MCP server' },
                headers: { type: 'object', description: 'HTTP headers for a remote server (string values)' },
                cwd: { type: 'string', description: 'Working directory for a stdio server' },
                scope: { type: 'string', enum: ['global', 'project'], description: 'Where to persist: global (~/.zeu-cli/mcp.json) or project (.mcp.json). Default global.' },
            },
            required: ['name'],
        },
    },
};
const REMOVE_SCHEMA = {
    type: 'function',
    function: {
        name: 'remove_mcp_server',
        description: 'Disconnect an MCP server and remove it from config. Requires user approval.',
        parameters: {
            type: 'object',
            properties: { name: { type: 'string', description: 'Server name to remove' } },
            required: ['name'],
        },
    },
};

export class McpManager {
    constructor({ workspaceRoot, home = os.homedir(), confirm = async () => false, allowManage = true, connectTimeoutMs = 120000, callTimeoutMs = 120000 } = {}) {
        this.workspaceRoot = workspaceRoot;
        this.home = home;
        this.confirm = confirm;
        this.allowManage = allowManage;
        this.connectTimeoutMs = connectTimeoutMs;
        this.callTimeoutMs = callTimeoutMs;
        this.clients = new Map();
        this.toolIndex = new Map();
        this.config = loadMcpConfig({ workspaceRoot, home });
    }

    get managementSchemas() {
        return this.allowManage ? [LIST_SCHEMA, ADD_SCHEMA, REMOVE_SCHEMA] : [LIST_SCHEMA];
    }

    get managementNames() {
        return new Set(this.managementSchemas.map((s) => s.function.name));
    }

    get schemas() {
        return [...this.toolIndex.values()].map((entry) => entry.schema);
    }

    get names() {
        return new Set(this.toolIndex.keys());
    }

    hasTool(name) {
        return this.toolIndex.has(name);
    }

    rebuildIndex() {
        this.toolIndex = new Map();
        for (const [server, entry] of this.clients) {
            for (const tool of entry.tools) {
                const base = sanitizeName(`${MCP_PREFIX}${server}__${tool.name}`);
                let unique = base;
                let n = 2;
                while (this.toolIndex.has(unique)) unique = `${base.slice(0, 60)}_${n++}`;
                this.toolIndex.set(unique, {
                    server,
                    tool: tool.name,
                    annotations: tool.annotations || {},
                    schema: {
                        type: 'function',
                        function: {
                            name: unique,
                            description: String(tool.description || `MCP tool ${tool.name} from server ${server}`).slice(0, 1024),
                            parameters: normalizeSchema(tool.inputSchema),
                        },
                    },
                });
            }
        }
    }

    async connectServer(name, spec) {
        await this.disconnectServer(name);
        let transport;
        try {
            transport = makeTransport(spec, this.workspaceRoot);
        } catch (error) {
            return { ok: false, error: error.message };
        }
        const client = new Client({ name: 'zeu-cli', version: '1.0.0' }, { capabilities: {} });
        try {
            await client.connect(transport, { timeout: this.connectTimeoutMs });
            const tools = await listAllTools(client);
            this.clients.set(name, { client, transport, tools, spec });
            this.rebuildIndex();
            return { ok: true, tools: tools.length };
        } catch (error) {
            try { await transport.close(); } catch { }
            return { ok: false, error: error.message };
        }
    }

    async disconnectServer(name) {
        const entry = this.clients.get(name);
        if (!entry) return;
        this.clients.delete(name);
        try { await entry.client.close(); } catch { }
        this.rebuildIndex();
    }

    async connectAll() {
        const results = {};
        for (const [name, spec] of Object.entries(this.config.servers)) {
            if (spec.disabled) { results[name] = { ok: false, error: 'disabled' }; continue; }
            results[name] = await this.connectServer(name, spec);
        }
        return results;
    }

    async callTool(name, args) {
        const entry = this.toolIndex.get(name);
        if (!entry) return `✗ Unknown MCP tool: ${name}`;
        const conn = this.clients.get(entry.server);
        if (!conn) return `✗ MCP server not connected: ${entry.server}`;
        if (entry.annotations.readOnlyHint !== true) {
            const ok = await this.confirm(`🔌 MCP ${entry.server}.${entry.tool}: ${summarizeArgs(args)}`);
            if (!ok) return '✗ Aborted by user: MCP tool not run';
        }
        try {
            const result = await conn.client.callTool({ name: entry.tool, arguments: args && typeof args === 'object' ? args : {} }, undefined, { timeout: this.callTimeoutMs });
            return flattenResult(result);
        } catch (error) {
            return `✗ MCP tool failed (${entry.server}.${entry.tool}): ${error.message}`;
        }
    }

    listServersText() {
        const names = Object.keys(this.config.servers);
        if (!names.length) return 'No MCP servers configured. Use add_mcp_server to install one (package, command, or url).';
        const lines = [];
        for (const name of names) {
            const spec = this.config.servers[name];
            const conn = this.clients.get(name);
            const status = spec.disabled ? 'disabled' : conn ? `connected (${conn.tools.length} tools)` : 'not connected';
            lines.push(`${name}: ${describeSpec(spec)} — ${status}`);
            if (conn) {
                for (const tool of conn.tools) lines.push(`  - mcp__${name}__${tool.name}`);
            }
        }
        return lines.join('\n');
    }

    async executeManagement(name, args) {
        switch (name) {
            case 'list_mcp_servers':
                return this.listServersText();
            case 'add_mcp_server':
                return this.addServer(args || {});
            case 'remove_mcp_server':
                return this.removeServer(args || {});
            default:
                return `✗ Unknown tool: ${name}`;
        }
    }

    async addServer(args) {
        if (!this.allowManage) return '✗ Adding MCP servers is disabled here.';
        const name = String(args.name || '').trim();
        if (!SERVER_NAME_RE.test(name)) return '✗ Invalid server name: use letters, digits, dot, dash or underscore (max 40).';
        let spec;
        try { spec = specFromArgs(args); } catch (error) { return `✗ ${error.message}`; }
        try { makeTransport(spec, this.workspaceRoot); } catch (error) { return `✗ ${error.message}`; }
        const scope = args.scope === 'project' ? 'project' : 'global';
        const ok = await this.confirm(`🔌 Add MCP server "${name}": ${describeSpec(spec)} (${scope})`);
        if (!ok) return '✗ Aborted by user: MCP server not added';
        let file;
        try { file = addServerToConfig(name, spec, { workspaceRoot: this.workspaceRoot, home: this.home, scope }); }
        catch (error) { return `✗ Could not save MCP config: ${error.message}`; }
        this.config.servers[name] = spec;
        const result = await this.connectServer(name, spec);
        if (!result.ok) return `✔ Saved "${name}" to ${file}, but connection failed: ${result.error}. It will retry on next start.`;
        const toolNames = (this.clients.get(name)?.tools || []).map((t) => `mcp__${name}__${t.name}`);
        return `✔ Added MCP server "${name}" (${result.tools} tools). Available: ${toolNames.join(', ') || '(none)'}`;
    }

    async removeServer(args) {
        if (!this.allowManage) return '✗ Removing MCP servers is disabled here.';
        const name = String(args.name || '').trim();
        if (!name) return '✗ Missing server name.';
        if (!(name in this.config.servers) && !this.clients.has(name)) return `✗ Unknown MCP server: ${name}`;
        const ok = await this.confirm(`🔌 Remove MCP server "${name}"?`);
        if (!ok) return '✗ Aborted by user: MCP server not removed';
        await this.disconnectServer(name);
        delete this.config.servers[name];
        try { removeServerFromConfig(name, { workspaceRoot: this.workspaceRoot, home: this.home }); }
        catch (error) { return `✗ Disconnected but could not update config: ${error.message}`; }
        return `✔ Removed MCP server "${name}".`;
    }

    async close() {
        for (const name of [...this.clients.keys()]) await this.disconnectServer(name);
    }
}

export function createMcpManager(options) {
    return new McpManager(options);
}
