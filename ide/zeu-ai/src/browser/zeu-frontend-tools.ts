// Zeu chat tools for the frontend agent: live web search / page fetch and browser automation.

import { ToolRequest, ToolCallResult } from '@theia/ai-core';
import { ZeuBrowseResult, ZeuBrowseRequest, ZeuPageResult, ZeuSearchResult, ZeuWebContext } from '../common/index.js';
import { ZeuFrontendWebService } from './zeu-frontend-web-service.js';

export function createZeuTools(web: ZeuFrontendWebService): {
    webSearchTool: ToolRequest;
    fetchUrlTool: ToolRequest;
    browseWebTool: ToolRequest;
} {
    const webSearchTool = createWebSearchTool(web);
    const fetchUrlTool = createFetchUrlTool(web);
    const browseWebTool = createBrowseWebTool(web);
    return { webSearchTool, fetchUrlTool, browseWebTool };
}

function parseToolArgs(argString: string): Record<string, unknown> {
    try {
        const parsed = JSON.parse(argString || '{}');
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    }
    catch {
        return {};
    }
}

export function createWebSearchTool(web: ZeuFrontendWebService): ToolRequest {
    return {
        id: 'web_search',
        name: 'web_search',
        description:
            'Search the live web and return ranked results with titles, URLs, and snippets. Use for current events, prices, docs, news, or any fact you are unsure about.',
        parameters: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search query' },
                max_results: { type: 'number', description: 'Number of results (1-10, default 5)' },
            },
            required: ['query'],
        },
        handler: async (argString: string): Promise<ToolCallResult> => {
            const args = parseToolArgs(argString);
            const query = String(args.query || '').trim();
            if (!query) {
                return 'web_search: a "query" is required.';
            }
            const maxResults = Number.isFinite(Number(args.max_results)) ? Number(args.max_results) : 5;
            const results = await web.search(query, maxResults);
            if (!results || results.length === 0) {
                return `No web results found for: ${query}`;
            }
            const lines = results.map(
                (result, index) => `${index + 1}. ${result.title}\nURL: ${result.url}\n${result.snippet || ''}`.trim()
            );
            return [`Live web results for "${query}":`, ...lines].join('\n\n');
        },
    };
}

export function createFetchUrlTool(web: ZeuFrontendWebService): ToolRequest {
    return {
        id: 'fetch_url',
        name: 'fetch_url',
        description: 'Fetch a web page and return readable text. Use after web_search to read a source in detail.',
        parameters: {
            type: 'object',
            properties: {
                url: { type: 'string', description: 'Full http(s) URL to read' },
                max_chars: { type: 'number', description: 'Maximum characters to return (default 4000)' },
            },
            required: ['url'],
        },
        handler: async (argString: string): Promise<ToolCallResult> => {
            const args = parseToolArgs(argString);
            const url = String(args.url || '').trim();
            if (!url) {
                return 'fetch_url: a "url" is required.';
            }
            const maxChars = Number.isFinite(Number(args.max_chars)) ? Number(args.max_chars) : 4000;
            const page = await web.fetchPage(url, maxChars);
            if (!page || !page.text) {
                return `Could not read page: ${url}`;
            }
            return page.text;
        },
    };
}

export function createBrowseWebTool(web: ZeuFrontendWebService): ToolRequest {
    return {
        id: 'browse_web',
        name: 'browse_web',
        description:
            'Drive a real cloud browser with a natural-language instruction. Use this to open websites, search, click links, fill forms, or read page content. Returns status DONE | CONTINUE | ASK_USER. If CONTINUE, call again with the same session_id to let the agent finish. If ASK_USER, relay the question to the user. Requires MULTION_API_KEY.',
        parameters: {
            type: 'object',
            properties: {
                instruction: { type: 'string', description: 'Natural-language browser instruction' },
                url: { type: 'string', description: 'Optional http(s) URL to start from' },
                session_id: { type: 'string', description: 'Optional MultiOn session id to continue' },
                max_steps: { type: 'number', description: 'Maximum browser steps (1-30, default 20)' },
                include_screenshot: { type: 'boolean', description: 'Include a screenshot URL (default true)' },
            },
            required: ['instruction'],
        },
        handler: async (argString: string): Promise<ToolCallResult> => {
            const args = parseToolArgs(argString);
            const instruction = String(args.instruction || '').trim();
            if (!instruction) {
                return 'browse_web: an "instruction" is required.';
            }
            const result = await web.browse?.(instruction, {
                ...(args.url ? { url: String(args.url) } : {}),
                ...(args.session_id ? { sessionId: String(args.session_id) } : {}),
                ...(Number.isFinite(Number(args.max_steps)) ? { maxSteps: Number(args.max_steps) } : {}),
                includeScreenshot: Boolean(args.include_screenshot ?? true),
            }) ?? { message: 'The Zeu backend browser automation service is not reachable. Start the desktop app with MULTION_API_KEY configured.', status: 'UNAVAILABLE', url: '', sessionId: '' };
            const parts = [`MultiOn status: ${result.status || 'UNKNOWN'}`];
            if (result.url) parts.push(`Current URL: ${result.url}`);
            parts.push(result.message || 'No message returned.');
            return parts.join('\n\n');
        },
    };
}
