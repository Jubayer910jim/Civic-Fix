"use strict";

const bcrypt = require("bcrypt");
const crypto = require("crypto");
const db = require("../config/db");

const email = "mainadmin@admin.com";
const name = "Civic Fix Administrator";
const reset = process.argv.includes("--reset-password");

async function main() {
    const connection = await db.getConnection();
    const password = crypto.randomBytes(24).toString("base64url");
    const hash = await bcrypt.hash(password, 12);
    try {
        await connection.query("ALTER TABLE users MODIFY role VARCHAR(32) NOT NULL DEFAULT 'citizen'");
        await connection.beginTransaction();
        const [rows] = await connection.query("SELECT user_id, role FROM users WHERE LOWER(email) = ? LIMIT 1 FOR UPDATE", [email]);
        if (rows.length && rows[0].role !== "admin") throw new Error(`${email} already belongs to a non-admin account.`);
        if (rows.length && !reset) {
            await connection.commit();
            console.log(`Admin account ${email} already exists. Use --reset-password to rotate its password.`);
            return;
        }
        if (rows.length) {
            await connection.query("UPDATE users SET password_hash = ?, account_status = 'active', email_verified = 1 WHERE user_id = ?", [hash, rows[0].user_id]);
        } else {
            const [created] = await connection.query(
                `INSERT INTO users (full_name, email, password_hash, auth_provider, role, account_status, email_verified)
                 VALUES (?, ?, ?, 'email', 'admin', 'active', 1)`, [name, email, hash]
            );
            await connection.query("UPDATE users SET username = CONCAT('admin_', user_id) WHERE user_id = ?", [created.insertId]);
        }
        await connection.commit();
        console.log("Admin account provisioned. Store this generated password now; only its hash is saved:");
        console.log(`Email: ${email}\nPassword: ${password}`);
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    } finally {
        connection.release();
        await db.end();
    }
}

main().catch(error => {
    console.error("Unable to provision admin account:", error.sqlMessage || error.message || error.code || String(error));
    process.exitCode = 1;
});
