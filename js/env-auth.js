import { LS_ENV_SESSION_KEY } from './constants.js';
import { state } from './state.js';

export function getClientEnvConfig() {
    return (window.__EARTHHAUL_ENV__ && typeof window.__EARTHHAUL_ENV__ === 'object')
        ? window.__EARTHHAUL_ENV__
        : (state.runtimeNetlifyEnv || {});
}

export async function fetchRuntimeNetlifyEnvIfNeeded() {
    if (window.__EARTHHAUL_ENV__ && typeof window.__EARTHHAUL_ENV__ === 'object') {
        return window.__EARTHHAUL_ENV__;
    }
    if (state.runtimeNetlifyEnv) return state.runtimeNetlifyEnv;
    if (!window.location || !window.location.protocol.startsWith('http')) {
        return {};
    }
    try {
        const res = await fetch('/.netlify/functions/env-auth', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
            const data = await res.json();
            if (data && data.ok) {
                state.runtimeNetlifyEnv = data;
                return state.runtimeNetlifyEnv;
            }
        }
    } catch (err) {
        // Not running with Netlify Functions; ignore silently
    }
    return {};
}

function sha256HexFallback(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const maxWord = Math.pow(2, 32);
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
        if (!isComposite[candidate]) {
            for (let i = 0; i < 313; i += candidate) {
                isComposite[i] = candidate;
            }
            hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
            k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
        }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
        const j = ascii.charCodeAt(i);
        words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length;) {
        const w = words.slice(j, (j += 16));
        const oldHash = hash.slice(0);
        for (let i = 0; i < 64; i++) {
            const w15 = w[i - 15], w2 = w[i - 2];
            const a = hash[0], e = hash[4];
            const temp1 = hash[7]
                + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
                + ((e & hash[5]) ^ ((~e) & hash[6]))
                + k[i]
                + (w[i] = i < 16 ? w[i] : (
                    w[i - 16]
                    + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
                    + w[i - 7]
                    + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
                ) | 0);
            const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
                + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
            hash.unshift((temp1 + temp2) | 0);
            hash.pop();
            hash[4] = (hash[4] + temp1) | 0;
        }
        for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    let result = '';
    for (let i = 0; i < 8; i++) {
        for (let j = 3; j + 1; j--) {
            const b = (hash[i] >> (j * 8)) & 255;
            result += ((b < 16) ? '0' : '') + b.toString(16);
        }
    }
    return result;
}

export async function sha256HexClient(str) {
    const utf8Bytes = new TextEncoder().encode(str);
    if (window.crypto && window.crypto.subtle) {
        const digest = await window.crypto.subtle.digest('SHA-256', utf8Bytes);
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let binary = '';
    for (let i = 0; i < utf8Bytes.length; i++) {
        binary += String.fromCharCode(utf8Bytes[i]);
    }
    return sha256HexFallback(binary);
}

export async function verifyEnvCredentials(identifier, password) {
    const normalizedUser = String(identifier || '').trim().toLowerCase();
    if (!normalizedUser || !password) return { ok: false };

    // 1. Prefer server-side Netlify Function verification when available
    if (window.location && window.location.protocol.startsWith('http')) {
        try {
            const res = await fetch('/.netlify/functions/env-auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: normalizedUser, password })
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.ok) {
                    return { ok: true, email: data.email || identifier.trim() };
                }
            } else if (res.status === 401) {
                return { ok: false };
            }
        } catch (err) {
            // Fall back to client-side salted hash if Netlify Function is not reachable
        }
    }

    // 2. Fallback to build-time salted SHA-256 hash injected from .env
    const envCfg = getClientEnvConfig();
    if (envCfg.hasEnvAuth && envCfg.authSalt && envCfg.authHash) {
        const candidate = await sha256HexClient(`${envCfg.authSalt}:${normalizedUser}:${password}`);
        if (candidate === envCfg.authHash) {
            return { ok: true, email: identifier.trim() };
        }
    }

    return { ok: false };
}

export function saveEnvSession(email) {
    try {
        localStorage.setItem(LS_ENV_SESSION_KEY, JSON.stringify({
            email: String(email || '').trim(),
            signedInAt: new Date().toISOString()
        }));
    } catch (e) {
        console.warn('Could not persist env session:', e);
    }
}

export function loadEnvSession() {
    try {
        const raw = localStorage.getItem(LS_ENV_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.email ? parsed : null;
    } catch (e) {
        return null;
    }
}

export function clearEnvSession() {
    try {
        localStorage.removeItem(LS_ENV_SESSION_KEY);
    } catch (e) {}
}
