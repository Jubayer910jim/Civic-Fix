const crypto = require("crypto");

const appSessions = new Map();
const registrationChallenges = new Map();
const APP_SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000;
const REGISTRATION_LIFETIME_MS = 15 * 60 * 1000;

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

function pruneExpired() {
    const now = Date.now();
    for (const [key, value] of appSessions) {
        if (value.expiresAt <= now) appSessions.delete(key);
    }
    for (const [key, value] of registrationChallenges) {
        if (value.expiresAt <= now) registrationChallenges.delete(key);
    }
}

function createAppSession(user) {
    pruneExpired();
    const token = crypto.randomBytes(32).toString("base64url");
    appSessions.set(hashToken(token), {
        user: {
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email || null,
            phone: user.phone || null,
            role: user.role
        },
        expiresAt: Date.now() + APP_SESSION_LIFETIME_MS
    });
    return token;
}

function resolveAppSession(token) {
    if (!token) return null;
    const key = hashToken(token);
    const session = appSessions.get(key);
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
        appSessions.delete(key);
        return null;
    }
    return session.user;
}

function revokeAppSession(token) {
    if (token) appSessions.delete(hashToken(token));
}

function createRegistrationChallenge(registration) {
    pruneExpired();
    const token = crypto.randomBytes(32).toString("base64url");
    registrationChallenges.set(hashToken(token), {
        registration,
        expiresAt: Date.now() + REGISTRATION_LIFETIME_MS
    });
    return token;
}

function resolveRegistrationChallenge(token) {
    if (!token) return null;
    const key = hashToken(token);
    const challenge = registrationChallenges.get(key);
    if (!challenge) return null;
    if (challenge.expiresAt <= Date.now()) {
        registrationChallenges.delete(key);
        return null;
    }
    return { key, registration: challenge.registration };
}

function completeRegistrationChallenge(key) {
    if (key) registrationChallenges.delete(key);
}

function getBearerToken(req) {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]+)$/i);
    return match ? match[1] : null;
}

function getRegistrationToken(req) {
    const token = req.get("x-civic-registration-token") || "";
    return /^[A-Za-z0-9_-]{32,}$/.test(token) ? token : null;
}

module.exports = {
    createAppSession,
    resolveAppSession,
    revokeAppSession,
    createRegistrationChallenge,
    resolveRegistrationChallenge,
    completeRegistrationChallenge,
    getBearerToken,
    getRegistrationToken
};
