"use strict";

const path = require("node:path");
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(__dirname, "node_modules", ".cache", "ms-playwright");
const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
    testDir: "./scripts",
    testMatch: "**/*.playwright.spec.js",
    timeout: 15000,
    expect: { timeout: 5000 },
    reporter: "list",
    use: {
        baseURL: "http://127.0.0.1:4179",
        browserName: "chromium",
        headless: true
    },
    webServer: {
        command: "node scripts/startTestServer.js",
        url: "http://127.0.0.1:4179/api/health",
        reuseExistingServer: !process.env.CI,
        timeout: 15000,
        gracefulShutdown: { signal: "SIGTERM", timeout: 5000 }
    }
});
