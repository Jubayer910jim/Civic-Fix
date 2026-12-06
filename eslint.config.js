"use strict";

const globals = require("globals");

module.exports = [
    {
        ignores: ["node_modules/**", "uploads/**", "playwright-report/**", "test-results/**"]
    },
    {
        files: ["server.js", "config/**/*.js", "routes/**/*.js", "scripts/**/*.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "commonjs",
            globals: globals.node
        },
        rules: {
            "no-undef": "error",
            "no-dupe-keys": "error",
            "no-unreachable": "error",
            "valid-typeof": "error"
        }
    },
    {
        files: ["public/js/**/*.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "script",
            globals: { ...globals.browser, L: "readonly", Chart: "readonly", google: "readonly" }
        },
        rules: {
            "no-undef": "error",
            "no-dupe-keys": "error",
            "no-unreachable": "error",
            "valid-typeof": "error"
        }
    }
];
