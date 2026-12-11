// Shared types and constants for the Zeu AI extension.
// These types cross the frontend/backend RPC boundary.

export const ZEU_AGENT_ID = 'zeu';
export const ZEU_MODEL_ID = 'groq/gpt-oss-120b';
export const ZEU_MODEL_NAME = 'Zeu (GPT-OSS 120B)';

export const ZEU_WEB_SERVICE_PATH = '/services/zeu/web';
export const ZEU_MULTION_SERVICE_PATH = '/services/zeu/multion';
export const ZEU_TOOLCHAIN_SERVICE_PATH = '/services/zeu/toolchains';

export const ZeuToolchainService = Symbol('ZeuToolchainService');

export interface ZeuToolchainInfo {
    id: string;
    name: string;
    category: 'language' | 'framework' | 'package-manager' | 'shell' | 'build-tool';
    executable: string;
    available: boolean;
    version: string;
}

export interface ZeuToolchainService {
    detect(): Promise<ZeuToolchainInfo[]>;
}

export interface ZeuSearchResult {
    title: string;
    url: string;
    snippet: string;
}

export interface ZeuPageResult {
    url: string;
    text: string;
    truncated: boolean;
}

export interface ZeuWebSource {
    title: string;
    url: string;
}

export interface ZeuWebContext {
    context: string;
    sources: ZeuWebSource[];
    query: string;
}

export interface ZeuBuildContextOptions {
    maxResults?: number;
    maxPages?: number;
    force?: boolean;
}

export interface ZeuWebStatus {
    tavily: boolean;
    brave: boolean;
}

export interface ZeuWebService {
    search(query: string, maxResults?: number): Promise<ZeuSearchResult[]>;
    fetchPage(url: string, maxChars?: number): Promise<ZeuPageResult>;
    buildContext(query: string, options?: ZeuBuildContextOptions): Promise<ZeuWebContext | null>;
    shouldUseWeb(query: string): Promise<boolean>;
    status(): Promise<ZeuWebStatus>;
}

export interface ZeuBrowseRequest {
    cmd: string;
    url?: string;
    sessionId?: string;
    maxSteps?: number;
    includeScreenshot?: boolean;
    local?: boolean;
    useProxy?: boolean;
    mode?: 'fast' | 'standard';
}

export interface ZeuBrowseResult {
    message: string;
    status: string;
    url: string;
    screenshot: string;
    sessionId: string;
}

export interface ZeuMultiOnStatus {
    configured: boolean;
}

export interface ZeuMultiOnService {
    status(): Promise<ZeuMultiOnStatus>;
    browse(request: ZeuBrowseRequest): Promise<ZeuBrowseResult>;
    close(sessionId: string): Promise<void>;
}
