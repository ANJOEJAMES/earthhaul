const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function sha256Hex(value) {
    return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function safeEqualHex(hexA, hexB) {
    if (!hexA || !hexB || hexA.length !== hexB.length) return false;
    return crypto.timingSafeEqual(Buffer.from(hexA, 'utf8'), Buffer.from(hexB, 'utf8'));
}

function readFallbackConfig() {
    try {
        const fallbackPath = path.join(__dirname, 'env-fallback.json');
        if (fs.existsSync(fallbackPath)) {
            return JSON.parse(fs.readFileSync(fallbackPath, 'utf8'));
        }
    } catch (err) {
        console.warn('Could not read env-fallback.json:', err.message);
    }
    return null;
}

function resolveFirebaseConfigFromEnv() {
    if (process.env.FIREBASE_CONFIG) {
        try {
            const parsed = JSON.parse(process.env.FIREBASE_CONFIG);
            if (parsed && parsed.apiKey && parsed.projectId) {
                return parsed;
            }
        } catch (err) {
            console.warn('Invalid FIREBASE_CONFIG env JSON:', err.message);
        }
    }

    const apiKey = (process.env.FIREBASE_API_KEY || '').trim();
    const authDomain = (process.env.FIREBASE_AUTH_DOMAIN || '').trim();
    const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const appId = (process.env.FIREBASE_APP_ID || '').trim();

    if (!apiKey || !authDomain || !projectId || !appId) {
        return null;
    }

    return {
        apiKey,
        authDomain,
        projectId,
        storageBucket: (process.env.FIREBASE_STORAGE_BUCKET || '').trim(),
        messagingSenderId: (process.env.FIREBASE_MESSAGING_SENDER_ID || '').trim(),
        appId
    };
}

exports.handler = async (event) => {
    const headers = {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
    };

    if (event.httpMethod === 'OPTIONS') {
        return { statusCode: 204, headers, body: '' };
    }

    const fallback = readFallbackConfig();

    if (event.httpMethod === 'GET') {
        const hasProcessEnvAuth = Boolean(process.env.USER_NAME && process.env.PASSWORD);
        const hasEnvAuth = hasProcessEnvAuth || Boolean(fallback && fallback.hasEnvAuth);
        const firebaseConfig = resolveFirebaseConfigFromEnv() || (fallback && fallback.firebaseConfig) || null;
        return {
            statusCode: 200,
            headers,
            body: JSON.stringify({
                ok: true,
                hasEnvAuth,
                firebaseConfig
            })
        };
    }

    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers,
            body: JSON.stringify({ ok: false, error: 'Method not allowed' })
        };
    }

    let body = {};
    try {
        body = JSON.parse(event.body || '{}');
    } catch (err) {
        return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ ok: false, error: 'Invalid request payload' })
        };
    }

    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !password) {
        return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ ok: false, error: 'Email/username and password are required.' })
        };
    }

    const envUser = (process.env.USER_NAME || '').trim().toLowerCase();
    const envPass = process.env.PASSWORD || '';

    if (envUser && envPass) {
        const userMatches = safeEqualHex(sha256Hex(username), sha256Hex(envUser));
        const passMatches = safeEqualHex(sha256Hex(password), sha256Hex(envPass));
        if (userMatches && passMatches) {
            return {
                statusCode: 200,
                headers,
                body: JSON.stringify({ ok: true, email: process.env.USER_NAME.trim() })
            };
        }
        return {
            statusCode: 401,
            headers,
            body: JSON.stringify({ ok: false, error: 'Invalid email or password.' })
        };
    }

    if (fallback && fallback.hasEnvAuth && fallback.authSalt && fallback.authHash) {
        const candidateHash = sha256Hex(`${fallback.authSalt}:${username}:${password}`);
        if (safeEqualHex(candidateHash, fallback.authHash)) {
            return {
                statusCode: 200,
                headers,
                body: JSON.stringify({ ok: true, email: fallback.email || username })
            };
        }
        return {
            statusCode: 401,
            headers,
            body: JSON.stringify({ ok: false, error: 'Invalid email or password.' })
        };
    }

    return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ ok: false, error: 'No environment login credentials configured.' })
    };
};
