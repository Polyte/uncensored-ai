import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apiRetryDelayMs, compactAgentMessages, createSessionStore, resolveWorkspacePath, resolveWorkspacePathInRoots } from './core.mjs';

test('workspace paths allow internal files and reject traversal and escaping symlinks', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-workspace-'));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-outside-'));
    t.after(() => {
        fs.rmSync(root, { recursive: true, force: true });
        fs.rmSync(outside, { recursive: true, force: true });
    });
    fs.writeFileSync(path.join(root, 'inside.txt'), 'ok');
    fs.symlinkSync(outside, path.join(root, 'escape'));

    assert.equal(resolveWorkspacePath(root, 'inside.txt'), path.join(root, 'inside.txt'));
    assert.equal(resolveWorkspacePath(root, 'new/file.txt', { allowMissing: true }), path.join(root, 'new/file.txt'));
    assert.throws(() => resolveWorkspacePath(root, '../outside.txt', { allowMissing: true }), /outside the selected workspace/u);
    assert.throws(() => resolveWorkspacePath(root, 'escape/secret.txt', { allowMissing: true }), /symlink outside/u);
});

test('multi-root resolution uses the base dir, reaches any root, and jails escapes', (t) => {
    const rootA = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-roots-a-'));
    const rootB = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-roots-b-'));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-roots-out-'));
    t.after(() => {
        for (const dir of [rootA, rootB, outside]) fs.rmSync(dir, { recursive: true, force: true });
    });
    fs.mkdirSync(path.join(rootA, 'proj'));
    fs.writeFileSync(path.join(rootB, 'b.txt'), 'b');

    const roots = [rootA, rootB];
    assert.equal(resolveWorkspacePathInRoots(roots, 'a.txt', { allowMissing: true }), path.join(rootA, 'a.txt'));
    assert.equal(resolveWorkspacePathInRoots(roots, path.join(rootB, 'b.txt')), path.join(rootB, 'b.txt'));
    assert.equal(
        resolveWorkspacePathInRoots(roots, 'new.txt', { allowMissing: true, base: path.join(rootA, 'proj') }),
        path.join(rootA, 'proj/new.txt'),
    );
    // Relative paths may climb out of a project into its workspace root.
    assert.equal(resolveWorkspacePathInRoots(roots, '../sibling.txt', { allowMissing: true, base: path.join(rootA, 'proj') }), path.join(rootA, 'sibling.txt'));
    assert.throws(() => resolveWorkspacePathInRoots(roots, path.join(outside, 'x.txt'), { allowMissing: true }), /outside the available workspaces/u);
    assert.throws(() => resolveWorkspacePathInRoots([rootA], '../escape.txt', { allowMissing: true }), /outside the selected workspace/u);
});

test('compactAgentMessages truncates old tool output but keeps structure and the current turn', () => {
    const big = 'x'.repeat(2000);
    const messages = [
        { role: 'system', content: 'system prompt' },
        { role: 'user', content: 'first task' },
        { role: 'assistant', content: null, tool_calls: [{ id: 'call_1', function: { name: 'read_file', arguments: '{}' } }] },
        { role: 'tool', tool_call_id: 'call_1', content: big },
        { role: 'user', content: 'current task' },
        { role: 'tool', tool_call_id: 'call_2', content: big },
    ];
    const compacted = compactAgentMessages(messages, 3000);
    assert.equal(compacted[0].content, 'system prompt');
    assert.equal(compacted[1].content, 'first task');
    assert.ok(compacted[3].content.length < 500);
    assert.equal(compacted[3].tool_call_id, 'call_1');
    assert.deepEqual(compacted[2].tool_calls, messages[2].tool_calls);
    assert.equal(compacted[4].content, 'current task');
    assert.equal(compacted[5].content, big);
    assert.deepEqual(compactAgentMessages(messages, 1000000), messages);
});

test('apiRetryDelayMs retries transient failures only and honors retry-after', () => {
    assert.equal(apiRetryDelayMs({ status: 401 }, 0), null);
    assert.equal(apiRetryDelayMs({ status: 400 }, 0), null);
    assert.equal(apiRetryDelayMs({ code: 'ECONNRESET' }, 0), 2000);
    assert.equal(apiRetryDelayMs({ status: 429 }, 2), 8000);
    assert.equal(apiRetryDelayMs({ status: 429, headers: { 'retry-after': '3' } }, 0), 3000);
    assert.equal(apiRetryDelayMs({ status: 503 }, 10), 30000);
});

test('session store creates, persists, lists and selects project sessions', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-workspace-'));
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zeu-home-'));
    t.after(() => {
        fs.rmSync(root, { recursive: true, force: true });
        fs.rmSync(home, { recursive: true, force: true });
    });

    const store = createSessionStore(root, home);
    const session = store.create('Fix startup', [{ role: 'user', content: 'fix it' }]);
    assert.equal(store.current().id, session.id);
    assert.equal(store.get(session.id).messages[0].content, 'fix it');
    assert.equal(store.list()[0].name, 'Fix startup');

    const second = store.create('Second');
    assert.equal(store.setCurrent(session.id), true);
    assert.equal(store.current().id, session.id);
    assert.equal(store.setCurrent('missing'), false);
    assert.equal(store.save({ ...session, messages: [{ role: 'assistant', content: 'done' }] }), true);
    assert.equal(store.get(session.id).messages[0].content, 'done');
    assert.notEqual(second.id, session.id);
});
