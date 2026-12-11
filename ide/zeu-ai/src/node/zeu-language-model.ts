// Zeu backend language model: OpenAI-compatible chat-completions streaming with
// multi-turn tool calling and API-key rotation. Built on the official OpenAI SDK
// so the same streaming + tool-loop mechanics are preserved as the stock Theia model.

import { injectable } from '@theia/core/shared/inversify';
import OpenAI from 'openai';
import {
    LanguageModel,
    LanguageModelMessage,
    LanguageModelResponse,
    LanguageModelStreamResponse,
    LanguageModelStreamResponsePart,
    LanguageModelStatus,
    ToolCallResult,
    ToolInvocationContext,
    createToolCallError,
    formatToolCallContentForModel,
    UserRequest,
    ToolRequest,
} from '@theia/ai-core';
import { ChatCompletionChunk, ChatCompletionAssistantMessageParam, ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources';
import { CancellationToken } from '@theia/core';
import { ZEU_MODEL_ID, ZEU_MODEL_NAME } from '../common/index.js';

interface PendingToolCall {
    id: string;
    name: string;
    arguments: string;
}

interface AssistantToolCallState {
    id: string;
    name: string;
    arguments: string;
}

@injectable()
export class ZeuOpenAiCompatibleLanguageModel implements LanguageModel {
    readonly id: string;
    readonly name: string;
    readonly vendor = 'openai';
    readonly status: LanguageModelStatus;
    readonly enableStreaming = true;
    readonly maxInputTokens: number;
    readonly maxOutputTokens: number;

    protected readonly apiKeys: string[];
    protected readonly modelName: string;
    protected readonly baseUrl: string;

    constructor() {
        const configuredBaseUrl = process.env.ZEU_AI_BASE_URL?.trim();
        const defaultModel = 'openai/gpt-oss-120b';
        this.modelName = process.env.ZEU_AI_MODEL?.trim() || defaultModel;
        this.name = process.env.ZEU_AI_NAME?.trim() || (this.modelName === defaultModel ? ZEU_MODEL_NAME : `Zeu (${this.modelName})`);
        this.id = this.modelName === defaultModel && !configuredBaseUrl ? ZEU_MODEL_ID : `zeu/${encodeURIComponent(this.modelName)}`;
        this.maxInputTokens = positiveInteger(process.env.ZEU_AI_MAX_INPUT_TOKENS, 32768);
        this.maxOutputTokens = positiveInteger(process.env.ZEU_AI_MAX_OUTPUT_TOKENS, 4096);

        try {
            this.baseUrl = configuredBaseUrl ? validateBaseUrl(configuredBaseUrl) : 'https://api.groq.com/openai/v1';
        } catch (error) {
            this.baseUrl = '';
            this.status = { status: 'unavailable', message: error instanceof Error ? error.message : String(error) };
            this.apiKeys = [];
            return;
        }

        const apiKeys = resolveApiKeys();
        // OpenAI-compatible local servers such as Ollama ignore the API key but the
        // OpenAI SDK requires a non-empty value. Explicit endpoints may omit a key.
        this.apiKeys = apiKeys.length ? apiKeys : configuredBaseUrl ? ['ollama'] : [];
        this.status = this.apiKeys.length
            ? { status: 'ready' }
            : { status: 'unavailable', message: 'Configure GROQ_API_KEY or set ZEU_AI_BASE_URL and ZEU_AI_API_KEY.' };
    }

    async request(request: UserRequest, cancellationToken?: CancellationToken): Promise<LanguageModelResponse> {
        const stream = this.streamChat(request, cancellationToken);
        return { stream };
    }

    async *streamChat(request: UserRequest, cancellationToken?: CancellationToken): AsyncGenerator<LanguageModelStreamResponsePart> {
        const keys = this.apiKeys;
        if (keys.length === 0) {
            throw new Error(this.status.message || 'Zeu AI provider is not configured.');
        }
        const tools: ChatCompletionTool[] | undefined = request.tools && request.tools.length > 0
            ? request.tools.map((tool: ToolRequest) => ({
                type: 'function',
                function: {
                    name: tool.name,
                    description: tool.description,
                    parameters: tool.parameters as unknown as Record<string, unknown>,
                },
            }))
            : undefined;

        let messages = this.toOpenAiMessages(request.messages);
        let currentKeyIndex = 0;

        while (true) {
            const apiKey = keys[currentKeyIndex % keys.length];
            const client = new OpenAI({
                apiKey,
                baseURL: this.baseUrl,
                maxRetries: 0,
                timeout: 300000,
            });
            try {
                const params: OpenAI.Chat.ChatCompletionCreateParamsStreaming = {
                    model: this.modelName,
                    messages,
                    stream: true,
                };
                if (tools) {
                    params.tools = tools;
                }
                if (request.settings) {
                    for (const [key, value] of Object.entries(request.settings)) {
                        (params as unknown as Record<string, unknown>)[key] = value;
                    }
                }
                const stream = await client.chat.completions.create(params);

                const toolCalls = new Map<number, PendingToolCall>();
                const assistantToolCalls: AssistantToolCallState[] = [];
                let assistantText = '';
                let finishReason: string | null | undefined;

                for await (const chunk of stream) {
                    const delta = chunk.choices?.[0]?.delta;
                    const content = delta?.content;
                    if (content) {
                        assistantText += content;
                        if (!cancellationToken?.isCancellationRequested) {
                            yield { content };
                        }
                    }
                    for (const toolCallDelta of delta?.tool_calls ?? []) {
                        const index = toolCallDelta.index ?? 0;
                        let slot = toolCalls.get(index);
                        if (!slot) {
                            slot = { id: toolCallDelta.id ?? '', name: toolCallDelta.function?.name ?? '', arguments: '' };
                            toolCalls.set(index, slot);
                        }
                        if (toolCallDelta.id) {
                            slot.id = toolCallDelta.id;
                        }
                        if (toolCallDelta.function?.name && !slot.name) {
                            slot.name = toolCallDelta.function.name;
                        }
                        if (toolCallDelta.function?.arguments) {
                            slot.arguments += toolCallDelta.function.arguments;
                            yield {
                                tool_calls: [
                                    {
                                        id: slot.id,
                                        argumentsDelta: true,
                                        function: { name: slot.name, arguments: toolCallDelta.function.arguments },
                                    },
                                ],
                            };
                        }
                    }
                    const choice = chunk.choices?.[0];
                    if (choice?.finish_reason) {
                        finishReason = choice.finish_reason;
                    }
                    if (chunk.usage) {
                        yield {
                            usage: {
                                input_tokens: chunk.usage.prompt_tokens ?? 0,
                                output_tokens: chunk.usage.completion_tokens ?? 0,
                            },
                        } as unknown as LanguageModelStreamResponsePart;
                    }
                    if (finishReason) {
                        break;
                    }
                }

                const pendingCalls = Array.from(toolCalls.values()).filter((call) => call.id && call.name);
                if (finishReason === 'tool_calls' && pendingCalls.length > 0) {
                    const results = await Promise.all(
                        pendingCalls.map(async (call) => {
                            let result: ToolCallResult;
                            const tool = request.tools?.find((candidate) => candidate.name === call.name);
                            if (!tool) {
                                result = createToolCallError(`Tool '${call.name}' not found in the available tools for this request.`, 'tool-not-available');
                            }
                            else {
                                try {
                                    result = await tool.handler(call.arguments, ToolInvocationContext.create(call.id, cancellationToken));
                                }
                                catch (error) {
                                    const errorMessage = error instanceof Error ? error.message : 'Tool execution failed';
                                    result = createToolCallError(errorMessage);
                                }
                            }
                            return { call, result };
                        })
                    );
                    for (const { call, result } of results) {
                        yield {
                            tool_calls: [
                                {
                                    id: call.id,
                                    finished: true,
                                    result,
                                    function: { name: call.name, arguments: call.arguments },
                                },
                            ],
                        };
                    }

                    const assistantMessage: ChatCompletionAssistantMessageParam = {
                        role: 'assistant',
                        content: assistantText || null,
                        tool_calls: pendingCalls.map((call) => ({
                            id: call.id,
                            type: 'function',
                            function: { name: call.name, arguments: call.arguments || '{}' },
                        })),
                    };
                    messages.push(assistantMessage);
                    for (const { call, result } of results) {
                        messages.push({
                            role: 'tool',
                            tool_call_id: call.id,
                            content: formatToolCallContentForModel(result),
                        });
                    }
                    continue;
                }
                break;
            }
            catch (error) {
                const status = (error as { status?: number })?.status;
                const message = error instanceof Error ? error.message : String(error);
                const authFailure = status === 401 || /401|Unauthorized|invalid api key|API key/i.test(message);
                if (authFailure && keys.length > 1) {
                    currentKeyIndex = (currentKeyIndex + 1) % keys.length;
                    continue;
                }
                throw error;
            }
        }
    }

    protected toOpenAiMessages(messages: LanguageModelMessage[]): ChatCompletionMessageParam[] {
        const result: ChatCompletionMessageParam[] = [];
        let pendingAssistant: ChatCompletionAssistantMessageParam | undefined;
        const flushAssistant = () => {
            if (pendingAssistant) {
                result.push(pendingAssistant);
                pendingAssistant = undefined;
            }
        };
        for (const message of messages) {
            if (message.type === 'tool_result') {
                flushAssistant();
                result.push({
                    role: 'tool',
                    tool_call_id: message.tool_use_id,
                    content: typeof message.content === 'string' ? message.content : formatToolCallContentForModel(message.content),
                });
            }
            else if (message.type === 'tool_use') {
                if (!pendingAssistant) {
                    pendingAssistant = { role: 'assistant', content: null, tool_calls: [] };
                }
                pendingAssistant.tool_calls = pendingAssistant.tool_calls ?? [];
                pendingAssistant.tool_calls.push({
                    id: message.id,
                    type: 'function',
                    function: { name: message.name, arguments: JSON.stringify(message.input ?? {}) },
                });
            }
            else if (message.type === 'text') {
                flushAssistant();
                const role = message.actor === 'system' ? 'system' : message.actor === 'user' ? 'user' : 'assistant';
                result.push({ role, content: message.text });
            }
        }
        flushAssistant();
        return result;
    }

}

function resolveApiKeys(): string[] {
    const generic = keysFromEnvironment(/^ZEU_AI_API_KEY(?:_\d+)?$/);
    return generic.length ? generic : keysFromEnvironment(/^GROQ_API_KEY(?:_\d+)?$/);
}

function keysFromEnvironment(pattern: RegExp): string[] {
    return Object.entries(process.env)
        .filter(([name, value]) => pattern.test(name) && !!value?.trim())
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .map(([, value]) => value!.trim());
}

function validateBaseUrl(value: string): string {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new Error('ZEU_AI_BASE_URL must be a valid HTTP or HTTPS URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('ZEU_AI_BASE_URL must use HTTP or HTTPS and cannot contain credentials, a query, or a fragment.');
    }
    return url.toString().replace(/\/$/, '');
}

function positiveInteger(value: string | undefined, fallback: number): number {
    const parsed = Number.parseInt(value || '', 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
