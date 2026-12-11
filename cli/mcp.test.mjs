import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
    createMcpManager,
    loadMcpConfig,
    addServerToConfig,
    removeServerFromConfig,
    specFromArgs,
} from './mcp.mjs';

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const SDK_ESM = path.join(CLI_DIR, 'node_modules', '@modelcontextprotocol', 'sdk', 'dist', 'esm');

// A minimal MCP stdio server fixture. Imports use absolute paths so the fixture
// resolves the SDK regardless of where it is written.
const SERVER_SOURCE = `
const { Server } = await import(${JSON.stringify(SDK_ESM + '/server/index.js')});
const { StdioServerTransport } = await import(${JSON.stringify(SDK_ESM + '/server/stdio.js')});
const { ListToolsRequestSchema, CallToolRequestSchema } = await import(${JSON.stringify(SDK_ESM + '/types.js')});
const server = new Server({ name: 'fixture', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
        { name: 'echo', description: 'Echo text', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }, annotations: { readOnlyHint: true } },
        { name: 'add', description: 'Add numbers', inputSchema: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } } },
        { name: 'fail', description: 'Always errors', inputSchema: { type: 'object', properties: {} } },
    ],
}));
server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args } = req.params;
    if (name === 'echo') return { content: [{ type: 'text', text: 'echo: ' + args.text }] };
    if (name === 'add') return { content: [{ type: 'text', text: String(args.a + args.b) }] };
    return { content: [{ type: 'text', text: 'boom' }], isError: true };
});
await server.connect(new StdioServerTransport());
`;

function makeFixture(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-mcp-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const serverFile = path.join(dir, 'server.mjs');
    fs.writeFileSync(serverFile, SERVER_SOURCE);
    const home = path.join(dir, 'home');
    const workspace = path.join(dir, 'ws');
    fs.mkdirSync(workspace, { recursive: true });
    const spec = { command: process.execPath, args: [serverFile] };
    return { dir, home, workspace, serverFile, spec };
}

test('connect discovers tools, prefixes names, gates non-read-only calls', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    const confirms = [];
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async (m) => { confirms.push(m); return true; } });
    t.after(() => mgr.close());

    const res = await mgr.connectServer('fx', spec);
    assert.equal(res.ok, true);
    assert.equal(res.tools, 3);
    assert.deepEqual([...mgr.names].sort(), ['mcp__fx__add', 'mcp__fx__echo', 'mcp__fx__fail']);

    const echo = await mgr.callTool('mcp__fx__echo', { text: 'hi' });
    assert.equal(echo, 'echo: hi');
    assert.equal(confirms.length, 0, 'read-only tool must not require consent');

    const add = await mgr.callTool('mcp__fx__add', { a: 2, b: 3 });
    assert.equal(add, '5');
    assert.equal(confirms.length, 1, 'non-read-only tool must require consent');

    const fail = await mgr.callTool('mcp__fx__fail', {});
    assert.match(fail, /^✗ boom/u);

    const unknown = await mgr.callTool('mcp__fx__nope', {});
    assert.match(unknown, /Unknown MCP tool/u);
});

test('consent denial aborts a non-read-only MCP call', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => false });
    t.after(() => mgr.close());
    await mgr.connectServer('fx', spec);
    const out = await mgr.callTool('mcp__fx__add', { a: 1, b: 1 });
    assert.match(out, /Aborted by user/u);
});

test('config persistence: add/load/remove across global and project scopes', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    addServerToConfig('globalfx', spec, { workspaceRoot: workspace, home, scope: 'global' });
    addServerToConfig('projfx', spec, { workspaceRoot: workspace, home, scope: 'project' });

    const merged = loadMcpConfig({ workspaceRoot: workspace, home });
    assert.deepEqual(Object.keys(merged.servers).sort(), ['globalfx', 'projfx']);
    assert.ok(fs.existsSync(path.join(home, '.zeu-cli', 'mcp.json')));
    assert.ok(fs.existsSync(path.join(workspace, '.mcp.json')));

    assert.equal(removeServerFromConfig('globalfx', { workspaceRoot: workspace, home }), true);
    assert.deepEqual(Object.keys(loadMcpConfig({ workspaceRoot: workspace, home }).servers), ['projfx']);
    assert.equal(removeServerFromConfig('missing', { workspaceRoot: workspace, home }), false);
});

test('project config overrides global by name', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    addServerToConfig('dup', { ...spec, marker: 'global' }, { workspaceRoot: workspace, home, scope: 'global' });
    addServerToConfig('dup', { ...spec, marker: 'project' }, { workspaceRoot: workspace, home, scope: 'project' });
    const merged = loadMcpConfig({ workspaceRoot: workspace, home });
    assert.equal(merged.servers.dup.marker, 'project');
});

test('add_mcp_server persists, connects and exposes tools; remove disconnects', async (t) => {
    const { home, workspace, serverFile } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true });
    t.after(() => mgr.close());

    const added = await mgr.executeManagement('add_mcp_server', { name: 'live', command: process.execPath, args: [serverFile] });
    assert.match(added, /✔ Added MCP server "live" \(3 tools\)/u);
    assert.ok(mgr.hasTool('mcp__live__echo'));
    assert.deepEqual(Object.keys(loadMcpConfig({ workspaceRoot: workspace, home }).servers), ['live']);

    const listed = await mgr.executeManagement('list_mcp_servers', {});
    assert.match(listed, /live: .*connected \(3 tools\)/u);

    const removed = await mgr.executeManagement('remove_mcp_server', { name: 'live' });
    assert.match(removed, /✔ Removed/u);
    assert.equal(mgr.hasTool('mcp__live__echo'), false);
    assert.deepEqual(Object.keys(loadMcpConfig({ workspaceRoot: workspace, home }).servers), []);
});

test('allowManage:false exposes only list_mcp_servers and refuses add/remove', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true, allowManage: false });
    t.after(() => mgr.close());
    assert.deepEqual(mgr.managementSchemas.map((s) => s.function.name), ['list_mcp_servers']);
    await mgr.connectServer('fx', spec);
    assert.match(await mgr.executeManagement('add_mcp_server', { name: 'x', command: 'node' }), /disabled/u);
    assert.match(await mgr.executeManagement('remove_mcp_server', { name: 'fx' }), /disabled/u);
});

test('web-style merge: core + MCP schemas and dispatch route correctly', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    addServerToConfig('fx', spec, { workspaceRoot: workspace, home, scope: 'global' });
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true, allowManage: false });
    t.after(() => mgr.close());
    await mgr.connectAll();

    // Mirror src/app/api/agent/route.js merge/dispatch with a stub core tool set.
    const core = { schemas: [{ type: 'function', function: { name: 'read_file', parameters: {} } }], names: new Set(['read_file']), executeTool: async () => 'core-result' };
    const toolSchemas = [...core.schemas, ...mgr.managementSchemas, ...mgr.schemas];
    const toolNames = new Set([...core.names, ...mgr.managementNames, ...mgr.names]);
    const executeTool = async (name, args) => {
        if (core.names.has(name)) return core.executeTool(name, args);
        if (mgr.managementNames.has(name)) return mgr.executeManagement(name, args);
        if (mgr.hasTool(name)) return mgr.callTool(name, args);
        return `✗ Unknown tool: ${name}`;
    };

    assert.ok(toolNames.has('read_file'));
    assert.ok(toolNames.has('list_mcp_servers'));
    assert.ok(toolNames.has('mcp__fx__echo'));
    assert.equal(toolSchemas.length, 1 + 1 + 3);
    assert.equal(await executeTool('read_file', {}), 'core-result');
    assert.equal(await executeTool('mcp__fx__echo', { text: 'web' }), 'echo: web');
    assert.match(await executeTool('list_mcp_servers', {}), /fx: .*connected/u);
    assert.match(await executeTool('bogus', {}), /Unknown tool/u);
});

test('tool name collisions across servers get unique names', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true });
    t.after(() => mgr.close());
    await mgr.connectServer('a', spec);
    await mgr.connectServer('b', spec);
    assert.ok(mgr.hasTool('mcp__a__echo'));
    assert.ok(mgr.hasTool('mcp__b__echo'));
    assert.equal(mgr.schemas.length, 6);
    assert.equal(new Set(mgr.schemas.map((s) => s.function.name)).size, 6);
});

test('specFromArgs builds npx/command/url specs and validates input', () => {
    assert.deepEqual(specFromArgs({ package: '@scope/server-foo', args: ['--x'] }), { command: 'npx', args: ['-y', '@scope/server-foo', '--x'] });
    assert.deepEqual(specFromArgs({ command: 'node', args: ['s.mjs'] }), { command: 'node', args: ['s.mjs'] });
    assert.deepEqual(specFromArgs({ url: 'https://example.com/mcp' }), { url: 'https://example.com/mcp' });
    assert.throws(() => specFromArgs({}), /Provide one of/u);
    assert.throws(() => specFromArgs({ package: 'bad name!' }), /Invalid npm package/u);
});

test('add_mcp_server rejects invalid names and unsafe commands', async (t) => {
    const { home, workspace } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true });
    t.after(() => mgr.close());
    assert.match(await mgr.executeManagement('add_mcp_server', { name: 'bad/name', command: 'node' }), /Invalid server name/u);
    assert.match(await mgr.executeManagement('add_mcp_server', { name: 'ok', command: 'sudo rm' }), /unsafe/u);
    assert.match(await mgr.executeManagement('add_mcp_server', { name: 'ok' }), /Provide one of/u);
});

test('close disconnects all servers and clears tools', async (t) => {
    const { home, workspace, spec } = makeFixture(t);
    const mgr = createMcpManager({ workspaceRoot: workspace, home, confirm: async () => true });
    await mgr.connectServer('fx', spec);
    assert.equal(mgr.clients.size, 1);
    await mgr.close();
    assert.equal(mgr.clients.size, 0);
    assert.equal(mgr.schemas.length, 0);
});
