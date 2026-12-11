import assert from 'node:assert/strict';
import test from 'node:test';
import { ZeuOpenAiCompatibleLanguageModel } from '../lib/node/zeu-language-model.js';
import { ZeuAgent } from '../lib/node/zeu-agent.js';
import { ZeuToolchainServiceImpl } from '../lib/node/zeu-toolchain-service.js';

const providerVariables = /^(?:ZEU_AI_(?:BASE_URL|MODEL|NAME|API_KEY(?:_\d+)?|MAX_INPUT_TOKENS|MAX_OUTPUT_TOKENS)|GROQ_API_KEY(?:_\d+)?)$/;

function withProviderEnvironment(values, callback) {
    const original = new Map(Object.entries(process.env).filter(([name]) => providerVariables.test(name)));
    for (const name of original.keys()) {
        delete process.env[name];
    }
    Object.assign(process.env, values);
    try {
        callback();
    } finally {
        for (const name of Object.keys(process.env)) {
            if (providerVariables.test(name)) {
                delete process.env[name];
            }
        }
        for (const [name, value] of original) {
            process.env[name] = value;
        }
    }
}

test('defaults to Groq and reports missing credentials', () => {
    withProviderEnvironment({}, () => {
        const model = new ZeuOpenAiCompatibleLanguageModel();
        assert.equal(model.id, 'groq/gpt-oss-120b');
        assert.equal(model.name, 'Zeu (GPT-OSS 120B)');
        assert.equal(model.status.status, 'unavailable');
        assert.match(model.status.message, /GROQ_API_KEY/);
    });
});

test('uses a configured OpenAI-compatible model and key rotation variables', () => {
    withProviderEnvironment({
        ZEU_AI_BASE_URL: 'https://api.deepseek.com/v1/',
        ZEU_AI_MODEL: 'deepseek-chat',
        ZEU_AI_API_KEY: 'primary-secret',
        ZEU_AI_API_KEY_2: 'secondary-secret',
        ZEU_AI_MAX_INPUT_TOKENS: '64000',
    }, () => {
        const model = new ZeuOpenAiCompatibleLanguageModel();
        assert.equal(model.id, 'zeu/deepseek-chat');
        assert.equal(model.name, 'Zeu (deepseek-chat)');
        assert.equal(model.status.status, 'ready');
        assert.equal(model.maxInputTokens, 64000);
    });
});

test('allows a keyless explicitly configured local endpoint', () => {
    withProviderEnvironment({ ZEU_AI_BASE_URL: 'http://127.0.0.1:11434/v1' }, () => {
        const model = new ZeuOpenAiCompatibleLanguageModel();
        assert.equal(model.status.status, 'ready');
    });
});

test('rejects endpoint URLs containing credentials or unsupported protocols', () => {
    for (const url of ['file:///tmp/model', 'https://user:pass@example.com/v1', 'https://example.com/v1?key=secret']) {
        withProviderEnvironment({ ZEU_AI_BASE_URL: url }, () => {
            const model = new ZeuOpenAiCompatibleLanguageModel();
            assert.equal(model.status.status, 'unavailable');
            assert.match(model.status.message, /ZEU_AI_BASE_URL/);
        });
    }
});

test('provides workspace inspection and reviewable edit tools to the Zeu agent', async () => {
    const agent = new ZeuAgent();
    agent.toolInvocationRegistry = {
        getFunctions: (...ids) => ids.map(name => ({ name, description: 'workspace tool' })),
    };
    const description = await agent.getSystemMessageDescription({});
    assert.ok(description.text.includes('inspect relevant files and diagnostics'));
    assert.ok(description.functionDescriptions.has('getWorkspaceFileList'));
    assert.ok(description.functionDescriptions.has('getWorkspaceDirectoryStructure'));
    assert.ok(description.functionDescriptions.has('web_search'));
    assert.ok(description.functionDescriptions.has('suggestFileReplacements'));
    assert.equal(description.functionDescriptions.has('runTask'), false);
});

test('detects installed toolchains by running fixed version commands', async () => {
    const toolchains = await new ZeuToolchainServiceImpl().detect();
    const node = toolchains.find(toolchain => toolchain.id === 'node');
    assert.equal(toolchains.length, 24);
    assert.equal(node.available, true);
    assert.match(node.version, /^v\d+\./);
    assert.ok(toolchains.every(toolchain => typeof toolchain.available === 'boolean'));
});
