"use strict";

const fs = require("fs");
const path = require("path");
const db = require("../config/db");

async function main() {
    const sql = fs.readFileSync(path.join(__dirname, "..", "civic_fix_admin_portal_migration.sql"), "utf8").replace(/^\s*--.*$/gm, "");
    const statements = sql.split(";").map(value => value.trim()).filter(Boolean);
    try {
        for (const statement of statements) await db.query(statement);
        console.log(`Admin portal migration applied (${statements.length} statements).`);
    } finally {
        await db.end();
    }
}

main().catch(error => {
    console.error("Unable to migrate admin portal:", error.sqlMessage || error.message || error.code || String(error));
    process.exitCode = 1;
});
