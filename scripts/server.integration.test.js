"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// These smoke tests deliberately avoid database-backed routes and never connect to Aiven.
process.env.DB_SSL = "false";
process.env.SESSION_SECRET = "civic-fix-test-session-secret-only";
process.env.NODE_ENV = "test";
const app = require("../server");

let server;
let baseUrl;

test.before(async () => {
    server = app.listen(0);
    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
    if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("health endpoint responds without a database connection", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).success, true);
});

test("homepage and authority portal assets are served", async () => {
    for (const path of ["/", "/authority.html", "/css/authority.css", "/js/authority.js"]) {
        const response = await fetch(`${baseUrl}${path}`);
        assert.equal(response.status, 200, `${path} should be served`);
    }
    const page = await fetch(`${baseUrl}/authority.html`).then(response => response.text());
    assert.match(page, /authorityInstitutionPicker/);
    assert.match(page, /City Corporation/);
    assert.match(page, /Pollibiddut/);
});

test("homepage shows the service notice and live report statistic cards", async () => {
    const page = await fetch(`${baseUrl}/`).then(response => response.text());
    assert.match(page, /Our services are currently available in Dhaka City only/);
    assert.match(page, /id="totalReportsSubmitted"/);
    assert.match(page, /id="totalReportsFixed"/);
    assert.match(page, /js\/index-page\.js/);
    const homepageScript = await fetch(`${baseUrl}/js/index-page.js`).then(response => response.text());
    assert.match(homepageScript, /api\/public\/statistics/);
});

test("public statistics endpoint has no write methods", async () => {
    for (const method of ["POST", "PATCH", "DELETE"]) {
        const response = await fetch(`${baseUrl}/api/public/statistics`, { method });
        assert.equal(response.status, 404, `${method} must not be able to modify public statistics`);
    }
});

test("API access control rejects unauthenticated protected routes", async () => {
    for (const path of ["/api/authority/announcements", "/api/institution/reports", "/api/admin/reports", "/api/citizen/reports", "/api/citizen/reverse-geocode?lat=23.8309865&lon=90.2581903"]) {
        const response = await fetch(`${baseUrl}${path}`);
        assert.equal(response.status, 401, `${path} should require a signed-in user`);
    }
});

test("security smoke test does not serve the local environment file", async () => {
    const response = await fetch(`${baseUrl}/.env`);
    assert.equal(response.status, 404);
});

test("performance smoke test handles 40 concurrent health requests", async () => {
    const startedAt = performance.now();
    const responses = await Promise.all(Array.from({ length: 40 }, () => fetch(`${baseUrl}/api/health`)));
    const elapsedMs = performance.now() - startedAt;
    assert.ok(responses.every(response => response.status === 200), "all health requests should succeed");
    assert.ok(elapsedMs < 10000, `health smoke requests took ${elapsedMs.toFixed(0)}ms`);
    console.log(`Performance smoke: 40 requests in ${elapsedMs.toFixed(0)}ms`);
});
