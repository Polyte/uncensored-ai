import { injectable } from '@theia/core/shared/inversify';
import { Agent, AIVariableContext, LanguageModelRequirement, LanguageModelMessage, PromptVariantSet, ToolRequest, AgentSpecificVariables, ToolInvocationRegistry } from '@theia/ai-core';
import { AbstractStreamParsingChatAgent, ChatAgentLocation, ChatModel, SystemMessageDescription } from '@theia/ai-chat';
import { inject } from '@theia/core/shared/inversify';
import { ZEU_AGENT_ID, ZEU_SYSTEM_PROMPT, ZeuWebContext } from '../common/index.js';
import { ZeuFrontendWebService } from '../browser/zeu-frontend-web-service.js';
import { createZeuTools } from '../browser/zeu-frontend-tools.js';

@injectable()
export class ZeuAgent extends AbstractStreamParsingChatAgent implements Agent {
    readonly id: string = ZEU_AGENT_ID;
    readonly name: string = 'Zeu';
    readonly description: string =
        'Zeu is an AI assistant for software engineering. It can inspect the open workspace, search files, propose edits for user review, and use live web search and browser automation.';
    readonly languageModelRequirements: LanguageModelRequirement[] = [{ purpose: 'chat', vendor: 'openai' }];
    readonly locations: ChatAgentLocation[] = [ChatAgentLocation.Panel];
    readonly tags: string[] = ['uncensored', 'assistant', 'coding'];
    readonly variables: string[] = [];
    readonly prompts: PromptVariantSet[] = [];
    readonly agentSpecificVariables: AgentSpecificVariables[] = [];
    readonly functions: string[] = ZEU_WORKSPACE_TOOL_IDS;

    protected readonly defaultLanguageModelPurpose: string = 'chat';
    protected systemPromptId: string | undefined;
    protected additionalToolRequests: ToolRequest[] = [];
    protected webContextProvider?: (query: string) => Promise<ZeuWebContext | null>;

    @inject(ToolInvocationRegistry)
    protected readonly toolInvocationRegistry!: ToolInvocationRegistry;

    constructor() {
        super();
        const webService = new ZeuFrontendWebService();
        const tools = createZeuTools(webService);
        this.additionalToolRequests = [tools.webSearchTool, tools.fetchUrlTool, tools.browseWebTool];
        this.webContextProvider = (query: string) => webService.buildContext(query);
    }

    addTools(...tools: ToolRequest[]): void {
        this.additionalToolRequests.push(...tools);
    }

    setWebContextProvider(provider: (query: string) => Promise<ZeuWebContext | null>): void {
        this.webContextProvider = provider;
    }

    protected async getSystemMessageDescription(context: AIVariableContext): Promise<SystemMessageDescription | undefined> {
        const functionDescriptions = new Map<string, ToolRequest>();
        for (const tool of this.toolInvocationRegistry.getFunctions(...ZEU_WORKSPACE_TOOL_IDS)) {
            functionDescriptions.set(tool.name, tool);
        }
        for (const tool of this.additionalToolRequests) {
            functionDescriptions.set(tool.name, tool);
        }
        return {
            text: `${ZEU_SYSTEM_PROMPT}\n\n${ZEU_WORKSPACE_GUIDANCE}`,
            functionDescriptions,
        };
    }

    protected async getMessages(model: ChatModel, includeResponseInProgress = false): Promise<LanguageModelMessage[]> {
        const messages = await super.getMessages(model, includeResponseInProgress);
        const provider = this.webContextProvider;
        if (!provider) {
            return messages;
        }
        let lastUserIndex = -1;
        let lastUser: LanguageModelMessage | undefined;
        for (let index = messages.length - 1; index >= 0; index -= 1) {
            const candidate = messages[index];
            if (candidate && candidate.type === 'text' && candidate.actor === 'user') {
                lastUserIndex = index;
                lastUser = candidate;
                break;
            }
        }
        if (lastUser) {
            const context = await provider(String((lastUser as { text?: string }).text || ''));
            const contextText = context?.context;
            if (contextText) {
                messages[lastUserIndex] = {
                    actor: 'user',
                    type: 'text',
                    text: `${(lastUser as { text?: string }).text || ''}\n\n${contextText}`,
                };
            }
        }
        return messages;
    }
}

// Only expose read tools and Theia's review-before-apply change-set tools here.
// Direct file writes and terminal/task execution remain in Theia's dedicated Coder agent.
const ZEU_WORKSPACE_TOOL_IDS = [
    'getWorkspaceFileList',
    'getWorkspaceDirectoryStructure',
    'getFileContent',
    'getFileDiagnostics',
    'findFilesByPattern',
    'searchInWorkspace',
    'suggestFileContent',
    'suggestFileReplacements',
    'listSkills',
    'getSkillFileContent',
];

const ZEU_WORKSPACE_GUIDANCE = `When a request concerns the open project, inspect relevant files and diagnostics before answering. Use search and file-list tools to locate code, then read the specific files you need. For requested code changes, use the suggest tools to prepare a change set for the user to review and apply. Do not claim a change was applied until the user applies it. Do not use shell commands for file edits.`;
