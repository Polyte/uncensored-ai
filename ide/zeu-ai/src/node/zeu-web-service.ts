// Backend implementation of the Zeu live-web service.
// Delegates to the ported web core (search / page-read / SSRF logic).

import { injectable } from '@theia/core/shared/inversify';
import { ZeuWebService as ZeuWebServiceContract, ZeuWebContext, ZeuWebStatus, ZeuBuildContextOptions, ZeuSearchResult, ZeuPageResult } from '../common/index.js';
import * as webCore from './zeu-web-core.js';

@injectable()
export class ZeuWebService implements ZeuWebServiceContract {
    async search(query: string, maxResults: number = 5): Promise<ZeuSearchResult[]> {
        const results: ZeuSearchResult[] = (await webCore.searchWeb(query, { maxResults })) || [];
        return results.map((result) => ({
            title: result.title ?? '',
            url: result.url ?? '',
            snippet: result.snippet ?? '',
        }));
    }

    async fetchPage(url: string, maxChars: number = 2600): Promise<ZeuPageResult> {
        const page = await webCore.fetchPageText(url, { maxChars });
        return {
            url: page.url,
            text: page.text ?? '',
            truncated: Boolean(page.truncated),
        };
    }

    async buildContext(query: string, options?: ZeuBuildContextOptions): Promise<ZeuWebContext | null> {
        const context = await webCore.buildWebContext(query, options);
        if (!context) {
            return null;
        }
        return {
            context: context.context,
            sources: context.sources ?? [],
            query: context.query ?? query,
        };
    }

    async shouldUseWeb(query: string): Promise<boolean> {
        return webCore.shouldUseWeb(query);
    }

    async status(): Promise<ZeuWebStatus> {
        const tavily = Boolean(process.env.TAVILY_API_KEY);
        const brave = Boolean(process.env.BRAVE_API_KEY);
        return { tavily, brave };
    }
}
