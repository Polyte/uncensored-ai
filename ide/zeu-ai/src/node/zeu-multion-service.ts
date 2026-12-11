// Backend implementation of the Zeu MultiOn browser-agent service.
// Delegates to the ported MultiOn core client wrapper.

import { injectable } from '@theia/core/shared/inversify';
import { ZeuMultiOnService as ZeuMultiOnServiceContract, ZeuBrowseRequest, ZeuBrowseResult } from '../common/index.js';
import * as multionCore from './zeu-multion-core.js';

@injectable()
export class ZeuMultiOnService implements ZeuMultiOnServiceContract {
    async status(): Promise<{ configured: boolean }> {
        return { configured: multionCore.isMultiOnConfigured() };
    }

    async browse(request: ZeuBrowseRequest): Promise<ZeuBrowseResult> {
        const result = await multionCore.browseWeb(request);
        return {
            message: result.message || '',
            status: result.status || 'UNKNOWN',
            url: result.url || '',
            screenshot: result.screenshot || '',
            sessionId: result.sessionId || request.sessionId || '',
        };
    }

    async close(sessionId: string): Promise<void> {
        await multionCore.closeBrowseSession(sessionId);
    }
}
