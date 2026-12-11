// src/app/api/browse/route.js
//
// MultiOn browser-agent endpoint.
// Accepts natural-language instructions and drives a real cloud browser via MultiOn.
//
// POST /api/browse
//   { cmd: "Open Hacker News and summarize the top post", url?: "https://news.ycombinator.com" }
//   { cmd: "Click the first result", sessionId: "<id from a previous response>" }
//   { action: "close", sessionId: "<id>" }
//
// The API key stays server-side (MULTION_API_KEY). The client only sees the
// agent's final message, status, current URL, and an optional screenshot URL.

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import {
    browseWeb,
    closeBrowseSession,
    isMultiOnConfigured,
} from '../../lib/multion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const MAX_INSTRUCTION_CHARS = 4000;
const MAX_URL_CHARS = 2048;
const MAX_STEPS_LIMIT = 30;

const RATE_LIMIT_MAX = 10;          // 10 browser instructions per minute per IP
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const DAILY_BROWSE_LIMIT = 100;     // 100 browser instructions per day per IP
const BROWSE_OWNER_COOKIE = 'zeu_browse_owner';
const BROWSE_SESSION_TTL = 86400;    // Forget browser ownership after 24 hours.

// Match the chat route's Turnstile session lifetime (30 minutes).
const TURNSTILE_SESSION_TTL = 1800;

// ── Redis (Turnstile sessions + distributed limits) ──
let _redis = null;
function getRedis() {
    if (!_redis && process.env.UPSTASH_REDIS_REST_URL) {
        _redis = new Redis({
            url: process.env.UPSTASH_REDIS_REST_URL,
            token: process.env.UPSTASH_REDIS_REST_TOKEN,
        });
    }
    return _redis;
}

let _ratelimit = null;
function getRateLimiter() {
    if (!_ratelimit && getRedis()) {
        _ratelimit = new Ratelimit({
            redis: getRedis(),
            limiter: Ratelimit.fixedWindow(RATE_LIMIT_MAX, '1 m'),
        });
    }
    return _ratelimit;
}

// ── In-memory fallbacks (single-process deployments / Redis offline) ──
const memoryRateLimitMap = new Map();
const memoryDailyMap = new Map();
const memorySessions = new Map(); // sessionId -> expiresAt (ms)
const memoryBrowseOwners = new Map(); // MultiOn sessionId -> { ownerId, expiresAt }

function pruneMap(map, ttlMs) {
    if (map.size < 10000) return;
    const now = Date.now();
    for (const [key, value] of map.entries()) {
        const timestamp = typeof value === 'object' && value !== null ? value.startTime : value;
        if (now - timestamp > ttlMs) map.delete(key);
    }
}

function checkMemoryRateLimit(ip) {
    const now = Date.now();
    pruneMap(memoryRateLimitMap, RATE_LIMIT_WINDOW_MS);
    const record = memoryRateLimitMap.get(ip);

    if (!record || now - record.startTime > RATE_LIMIT_WINDOW_MS) {
        memoryRateLimitMap.set(ip, { count: 1, startTime: now });
        return { success: true, remaining: RATE_LIMIT_MAX - 1 };
    }
    if (record.count >= RATE_LIMIT_MAX) {
        return { success: false, remaining: 0 };
    }
    record.count += 1;
    return { success: true, remaining: RATE_LIMIT_MAX - record.count };
}

async function checkRateLimit(ip) {
    const ratelimit = getRateLimiter();
    if (ratelimit) {
        try {
            return await ratelimit.limit(ip);
        } catch (error) {
            console.error('[BROWSE RATE LIMIT ERROR, USING MEMORY]', error?.message || error);
        }
    }
    return checkMemoryRateLimit(ip);
}

async function checkDailyCap(ip) {
    const redis = getRedis();
    if (redis) {
        const key = `browse:daily:${ip}`;
        try {
            const count = await redis.incr(key);
            if (count === 1) await redis.expire(key, 86400);
            return count <= DAILY_BROWSE_LIMIT;
        } catch (error) {
            console.error('[BROWSE DAILY CAP ERROR, USING MEMORY]', error?.message || error);
        }
    }

    const now = Date.now();
    pruneMap(memoryDailyMap, 86400 * 1000);
    const record = memoryDailyMap.get(ip);
    if (!record || now - record.startTime > 86400 * 1000) {
        memoryDailyMap.set(ip, { count: 1, startTime: now });
        return true;
    }
    if (record.count >= DAILY_BROWSE_LIMIT) return false;
    record.count += 1;
    return true;
}

// ── Request helpers ──
function isDevelopmentEnvironment() {
    return process.env.NODE_ENV === 'development';
}

function extractClientIp(request) {
    return (
        request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-real-ip') ||
        (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
        request.ip ||
        '127.0.0.1'
    );
}

function isAllowedOrigin(request) {
    if (isDevelopmentEnvironment()) return true;

    const host = request.headers.get('host');
    if (!host) return false;

    const target = request.headers.get('origin') || request.headers.get('referer');
    if (!target) return false;

    try {
        return new URL(target).host.toLowerCase() === host.toLowerCase();
    } catch {
        return false;
    }
}

function isValidHttpUrl(value) {
    if (typeof value !== 'string' || value.length > MAX_URL_CHARS) return false;
    try {
        const parsed = new URL(value);
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:')
            && !parsed.username
            && !parsed.password;
    } catch {
        return false;
    }
}

function isValidSessionId(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function isValidOwnerId(value) {
    return typeof value === 'string'
        && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function ownsBrowseSession(sessionId, ownerId) {
    if (!sessionId || !isValidOwnerId(ownerId)) return false;
    const redis = getRedis();
    if (redis) {
        try {
            return (await redis.get(`browse:owner:${sessionId}`)) === ownerId;
        } catch (error) {
            console.error('[BROWSE OWNER READ ERROR, USING MEMORY]', error?.message || error);
        }
    }
    const record = memoryBrowseOwners.get(sessionId);
    if (!record || record.expiresAt < Date.now()) {
        memoryBrowseOwners.delete(sessionId);
        return false;
    }
    return record.ownerId === ownerId;
}

async function storeBrowseSessionOwner(sessionId, ownerId) {
    const redis = getRedis();
    if (redis) {
        try {
            await redis.set(`browse:owner:${sessionId}`, ownerId, { ex: BROWSE_SESSION_TTL });
            return;
        } catch (error) {
            console.error('[BROWSE OWNER WRITE ERROR, USING MEMORY]', error?.message || error);
        }
    }
    if (memoryBrowseOwners.size >= 10000) {
        const now = Date.now();
        for (const [key, record] of memoryBrowseOwners) {
            if (record.expiresAt < now) memoryBrowseOwners.delete(key);
        }
    }
    memoryBrowseOwners.set(sessionId, {
        ownerId,
        expiresAt: Date.now() + BROWSE_SESSION_TTL * 1000,
    });
}

async function forgetBrowseSessionOwner(sessionId) {
    const redis = getRedis();
    if (redis) {
        try {
            await redis.del(`browse:owner:${sessionId}`);
        } catch (error) {
            console.error('[BROWSE OWNER DELETE ERROR, USING MEMORY]', error?.message || error);
        }
    }
    memoryBrowseOwners.delete(sessionId);
}

// ── Turnstile / verified-session gate ──
async function readVerifiedSession(sessionId) {
    if (!sessionId) return false;

    const redis = getRedis();
    if (redis) {
        try {
            return Boolean(await redis.get(`session:${sessionId}`));
        } catch (error) {
            console.error('[BROWSE SESSION READ ERROR, USING MEMORY]', error?.message || error);
        }
    }

    const expiresAt = memorySessions.get(sessionId);
    if (!expiresAt) return false;
    if (expiresAt < Date.now()) {
        memorySessions.delete(sessionId);
        return false;
    }
    return true;
}

async function storeVerifiedSession(sessionId) {
    const redis = getRedis();
    if (redis) {
        try {
            await redis.set(`session:${sessionId}`, '1', { ex: TURNSTILE_SESSION_TTL });
            return;
        } catch (error) {
            console.error('[BROWSE SESSION WRITE ERROR, USING MEMORY]', error?.message || error);
        }
    }
    memorySessions.set(sessionId, Date.now() + TURNSTILE_SESSION_TTL * 1000);
}

async function verifyRequestSession(request, body) {
    const needsTurnstile = Boolean(process.env.TURNSTILE_SECRET_KEY) && !isDevelopmentEnvironment();
    if (!needsTurnstile) {
        return { verified: true, newSessionId: null };
    }

    const cookieStore = await cookies();
    const sessionId = cookieStore.get('cf_verified')?.value;
    if (await readVerifiedSession(sessionId)) {
        return { verified: true, newSessionId: null };
    }

    const token = body?.turnstileToken;
    if (!token) {
        return {
            verified: false,
            status: 403,
            error: 'Verification required. Please complete the security check.',
        };
    }

    const ip = extractClientIp(request);
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `secret=${encodeURIComponent(process.env.TURNSTILE_SECRET_KEY)}&response=${encodeURIComponent(token)}&remoteip=${encodeURIComponent(ip)}`,
    });
    const verifyData = await verifyRes.json();
    if (!verifyData.success) {
        return {
            verified: false,
            status: 403,
            error: 'Verification failed. Please refresh the page and try again.',
        };
    }

    const newSessionId = crypto.randomUUID();
    await storeVerifiedSession(newSessionId);
    return { verified: true, newSessionId };
}

// ── Responses ──
function jsonError(message, status = 400) {
    return NextResponse.json({ ok: false, error: message }, {
        status,
        headers: { 'Cache-Control': 'no-store' },
    });
}

function mapMultiOnError(error) {
    const status = error?.statusCode || error?.status;

    if (error?.code === 'MULTION_NOT_CONFIGURED') {
        return { status: 503, message: error.message };
    }
    if (status === 401 || status === 403) {
        return {
            status: 502,
            message: 'The browser agent credentials were rejected by MultiOn. Check MULTION_API_KEY.',
        };
    }
    if (status === 402) {
        return {
            status: 402,
            message: 'The browser agent is out of MultiOn credits. Add credits to continue.',
        };
    }
    if (status === 408 || status === 504 || error?.name === 'MultiOnTimeoutError') {
        return {
            status: 504,
            message: 'The browser agent timed out. Try a shorter instruction or continue the session.',
        };
    }
    if (status === 422) {
        return {
            status: 400,
            message: `The browser agent rejected the instruction: ${String(error?.message || '').slice(0, 300)}`,
        };
    }
    return {
        status: 502,
        message: 'The browser agent could not complete the request. Please try again.',
    };
}

// ── GET: lightweight status for the UI ──
export async function GET() {
    return NextResponse.json(
        { ok: true, configured: isMultiOnConfigured() },
        { headers: { 'Cache-Control': 'no-store' } }
    );
}

// ── POST: run or continue a browser instruction ──
export async function POST(request) {
    try {
        if (!isAllowedOrigin(request)) {
            return jsonError('Forbidden request origin', 403);
        }

        let body;
        try {
            body = await request.json();
        } catch {
            return jsonError('Request body must be valid JSON.', 400);
        }
        if (!body || typeof body !== 'object') {
            return jsonError('Request body must be a JSON object.', 400);
        }

        const action = body.action === 'close' ? 'close' : 'browse';
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
        if (sessionId && !isValidSessionId(sessionId)) {
            return jsonError('Invalid browser session id.', 400);
        }

        const cookieStore = await cookies();
        const cookieOwnerId = cookieStore.get(BROWSE_OWNER_COOKIE)?.value || '';
        const ownerId = isValidOwnerId(cookieOwnerId) ? cookieOwnerId : '';

        // MultiOn session IDs are client-visible, so possession of an ID alone
        // must never authorize continuing or closing the remote browser.
        if (sessionId && (!ownerId || !(await ownsBrowseSession(sessionId, ownerId)))) {
            return jsonError('Browser session not found or no longer available.', 404);
        }

        // Closing a session is a local cleanup operation; no LLM / browsing cost.
        if (action === 'close') {
            if (!sessionId) return jsonError('A sessionId is required to close a session.', 400);
            try {
                await closeBrowseSession(sessionId);
            } catch (error) {
                // A missing/expired session is already effectively closed.
                console.error('[BROWSE CLOSE ERROR]', error?.message || error);
            }
            await forgetBrowseSessionOwner(sessionId);
            return NextResponse.json(
                { ok: true, closed: true },
                { headers: { 'Cache-Control': 'no-store' } }
            );
        }

        if (!isMultiOnConfigured()) {
            return jsonError(
                'The browser agent is not configured. Add MULTION_API_KEY to the server environment.',
                503
            );
        }

        const cmd = typeof body.cmd === 'string' ? body.cmd.trim() : '';
        if (!cmd) return jsonError('A browser instruction (cmd) is required.', 400);
        if (cmd.length > MAX_INSTRUCTION_CHARS) {
            return jsonError(`Instruction is too long (max ${MAX_INSTRUCTION_CHARS} characters).`, 400);
        }

        const url = typeof body.url === 'string' ? body.url.trim() : '';
        if (url && !isValidHttpUrl(url)) {
            return jsonError('URL must be a valid http(s) URL.', 400);
        }

        const maxSteps = Number.isFinite(Number(body.maxSteps))
            ? Math.min(MAX_STEPS_LIMIT, Math.max(1, Math.floor(Number(body.maxSteps))))
            : 20;

        // Origin gate -> rate limit -> daily cap -> Turnstile session.
        const ip = extractClientIp(request);
        const rate = await checkRateLimit(ip);
        if (rate && !rate.success) {
            return jsonError("You're sending browser instructions too fast. Wait a moment and try again.", 429);
        }
        if (!(await checkDailyCap(ip))) {
            return jsonError("You've reached today's browser-agent limit. Try again tomorrow.", 429);
        }

        const sessionCheck = await verifyRequestSession(request, body);
        if (!sessionCheck.verified) {
            return jsonError(sessionCheck.error, sessionCheck.status || 403);
        }

        const browseOwnerId = ownerId || crypto.randomUUID();

        const result = await browseWeb({
            cmd,
            url: url || undefined,
            sessionId: sessionId || undefined,
            maxSteps,
            includeScreenshot: body.includeScreenshot !== false,
            local: body.local === true,
            useProxy: body.useProxy === true,
            mode: body.mode === 'fast' ? 'fast' : 'standard',
        });

        if (result.sessionId) {
            await storeBrowseSessionOwner(result.sessionId, browseOwnerId);
        }

        const headers = { 'Cache-Control': 'no-store' };
        const response = NextResponse.json(
            {
                ok: true,
                ...result,
                // Never expose internal credentials or raw SDK errors.
            },
            { headers }
        );
        const secureCookie = process.env.NODE_ENV === 'production';
        if (sessionCheck.newSessionId) {
            response.cookies.set('cf_verified', sessionCheck.newSessionId, {
                httpOnly: true,
                path: '/',
                maxAge: TURNSTILE_SESSION_TTL,
                sameSite: 'lax',
                secure: secureCookie,
            });
        }
        if (!ownerId) {
            response.cookies.set(BROWSE_OWNER_COOKIE, browseOwnerId, {
                httpOnly: true,
                path: '/',
                maxAge: BROWSE_SESSION_TTL,
                sameSite: 'lax',
                secure: secureCookie,
            });
        }
        return response;
    } catch (error) {
        console.error('[BROWSE API ERROR]', error?.message || error);
        const mapped = mapMultiOnError(error);
        return jsonError(mapped.message, mapped.status);
    }
}
