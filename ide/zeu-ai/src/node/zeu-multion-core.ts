// @ts-nocheck
// Ported from src/app/lib/multion.js. Keep MultiOn request/response behavior in sync.
// src/app/lib/multion.js
//
// Server-side MultiOn (browser agent) wrapper.
// MultiOn takes a natural-language instruction and drives a real cloud browser:
// opening pages, clicking, typing, filling forms, and extracting the result.
//
// Requires MULTION_API_KEY in the server environment.
// Never import this file from a client component — the API key must stay on the server.

import { MultiOnClient } from 'multion';

const DEFAULT_MAX_STEPS = 20;
const DEFAULT_TIMEOUT_SECONDS = 180;

let cachedClient = null;
let cachedKey = '';

export function isMultiOnConfigured() {
    return Boolean(process.env.MULTION_API_KEY);
}

function getClient() {
    const apiKey = process.env.MULTION_API_KEY;
    if (!apiKey) {
        const error = new Error(
            'MultiOn is not configured. Add MULTION_API_KEY to the server environment.'
        );
        error.code = 'MULTION_NOT_CONFIGURED';
        throw error;
    }

    if (!cachedClient || cachedKey !== apiKey) {
        cachedClient = new MultiOnClient({ apiKey });
        cachedKey = apiKey;
    }
    return cachedClient;
}

/**
 * Browse the web with a natural-language instruction.
 *
 * @param {object} options
 * @param {string} options.cmd                 Instruction for the browser agent
 * @param {string} [options.url]               Optional starting URL
 * @param {string} [options.sessionId]         Continue an existing session
 * @param {number} [options.maxSteps]          Max steps (default 20)
 * @param {boolean} [options.includeScreenshot] Include a final screenshot URL
 * @param {boolean} [options.local]            Run via local Chrome extension instead of cloud
 * @param {boolean} [options.useProxy]         Use a residential proxy for the session
 * @param {'fast'|'standard'} [options.mode]   MultiOn agent mode
 * @returns {Promise<{message: string, status: string, url: string, screenshot: string, sessionId: string}>}
 */
export async function browseWeb({
    cmd,
    url,
    sessionId,
    maxSteps = DEFAULT_MAX_STEPS,
    includeScreenshot = true,
    local = false,
    useProxy = false,
    mode,
} = {}) {
    const client = getClient();

    const request = {
        cmd: String(cmd || '').trim(),
        ...(url ? { url: String(url) } : {}),
        ...(sessionId ? { sessionId: String(sessionId) } : {}),
        ...(Number.isFinite(Number(maxSteps)) ? { maxSteps: Number(maxSteps) } : {}),
        includeScreenshot: Boolean(includeScreenshot),
        local: Boolean(local),
        useProxy: Boolean(useProxy),
        ...(mode === 'fast' || mode === 'standard' ? { mode } : {}),
    };

    const result = await client.browse(request, {
        timeoutInSeconds: DEFAULT_TIMEOUT_SECONDS,
        maxRetries: 1,
    });

    return {
        message: result.message || '',
        status: result.status || 'UNKNOWN',
        url: result.url || '',
        screenshot: result.screenshot || '',
        sessionId: result.sessionId || request.sessionId || '',
    };
}

/**
 * Close a MultiOn browser session.
 */
export async function closeBrowseSession(sessionId) {
    const client = getClient();
    return client.sessions.close(String(sessionId), {
        timeoutInSeconds: 30,
        maxRetries: 0,
    });
}
