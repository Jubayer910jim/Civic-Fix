"use strict";

const db = require("../config/db");

async function main() {
    try {
        const [columns] = await db.query(`
            SELECT COLUMN_NAME FROM information_schema.columns
            WHERE table_schema = DATABASE() AND table_name = 'reports'
              AND column_name = 'assigned_institution_id'
        `);
        if (!columns.length) {
            await db.query(`
                ALTER TABLE reports
                ADD COLUMN assigned_institution_id INT(10) UNSIGNED NULL DEFAULT NULL AFTER image_path
            `);
            console.log("Added reports.assigned_institution_id.");
        }

        const [indexes] = await db.query(`
            SELECT INDEX_NAME FROM information_schema.statistics
            WHERE table_schema = DATABASE() AND table_name = 'reports'
              AND index_name = 'idx_reports_assigned_institution'
        `);
        if (!indexes.length) {
            await db.query("ALTER TABLE reports ADD KEY idx_reports_assigned_institution (assigned_institution_id)");
            console.log("Added the institution assignment index.");
        }

        const [constraints] = await db.query(`
            SELECT CONSTRAINT_NAME FROM information_schema.key_column_usage
            WHERE table_schema = DATABASE() AND table_name = 'reports'
              AND column_name = 'assigned_institution_id'
              AND referenced_table_name = 'institutions'
        `);
        if (!constraints.length) {
            await db.query(`
                ALTER TABLE reports
                ADD CONSTRAINT fk_reports_assigned_institution
                FOREIGN KEY (assigned_institution_id)
                REFERENCES institutions (institution_id) ON DELETE SET NULL
            `);
            console.log("Added the institution assignment foreign key.");
        }

        await db.query(`
            CREATE TABLE IF NOT EXISTS institution_report_workflow (
                report_id INT(10) UNSIGNED NOT NULL,
                assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                due_at DATETIME NOT NULL,
                priority VARCHAR(32) NOT NULL DEFAULT 'medium',
                resolution_note TEXT NULL,
                resolution_submitted_at DATETIME NULL,
                citizen_decision VARCHAR(32) NULL,
                citizen_decided_at DATETIME NULL,
                PRIMARY KEY (report_id),
                CONSTRAINT fk_institution_report_workflow_report
                    FOREIGN KEY (report_id) REFERENCES reports (report_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        console.log("Ensured institution report workflow table exists.");

        await db.query(`
            CREATE TABLE IF NOT EXISTS report_duplicate_groups (
                duplicate_group_id INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                group_code VARCHAR(32) NOT NULL,
                institution_id INT(10) UNSIGNED NOT NULL,
                created_by INT(10) UNSIGNED NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                forwarded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (duplicate_group_id),
                UNIQUE KEY uq_report_duplicate_groups_code (group_code),
                KEY idx_report_duplicate_groups_institution (institution_id),
                CONSTRAINT fk_report_duplicate_groups_institution
                    FOREIGN KEY (institution_id) REFERENCES institutions (institution_id),
                CONSTRAINT fk_report_duplicate_groups_admin
                    FOREIGN KEY (created_by) REFERENCES users (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS report_duplicate_group_members (
                duplicate_group_id INT(10) UNSIGNED NOT NULL,
                report_id INT(10) UNSIGNED NOT NULL,
                PRIMARY KEY (duplicate_group_id, report_id),
                UNIQUE KEY uq_report_duplicate_group_member (report_id),
                CONSTRAINT fk_report_duplicate_group_members_group
                    FOREIGN KEY (duplicate_group_id) REFERENCES report_duplicate_groups (duplicate_group_id) ON DELETE CASCADE,
                CONSTRAINT fk_report_duplicate_group_members_report
                    FOREIGN KEY (report_id) REFERENCES reports (report_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        console.log("Ensured duplicate review tables exist.");

        await db.query(`
            UPDATE institution_report_workflow w
            JOIN reports r ON r.report_id = w.report_id
            LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
            SET w.priority = CASE
                    WHEN LOWER(COALESCE(a.suggested_priority, w.priority, 'medium')) IN ('critical', 'urgent', 'high') THEN 'high'
                    WHEN LOWER(COALESCE(a.suggested_priority, w.priority, 'medium')) = 'low' THEN 'low'
                    ELSE 'medium'
                END,
                w.due_at = CASE
                    WHEN LOWER(COALESCE(a.suggested_priority, w.priority, 'medium')) IN ('critical', 'urgent', 'high') THEN DATE_ADD(w.assigned_at, INTERVAL 1 DAY)
                    WHEN LOWER(COALESCE(a.suggested_priority, w.priority, 'medium')) = 'low' THEN DATE_ADD(w.assigned_at, INTERVAL 7 DAY)
                    ELSE DATE_ADD(w.assigned_at, INTERVAL 3 DAY)
                END
        `);
        await db.query(`
            INSERT INTO institution_report_workflow (report_id, assigned_at, due_at, priority)
            SELECT r.report_id, COALESCE(r.updated_at, r.created_at),
                   CASE
                       WHEN LOWER(COALESCE(a.suggested_priority, 'medium')) IN ('critical', 'urgent', 'high') THEN DATE_ADD(COALESCE(r.updated_at, r.created_at), INTERVAL 1 DAY)
                       WHEN LOWER(COALESCE(a.suggested_priority, 'medium')) = 'low' THEN DATE_ADD(COALESCE(r.updated_at, r.created_at), INTERVAL 7 DAY)
                       ELSE DATE_ADD(COALESCE(r.updated_at, r.created_at), INTERVAL 3 DAY)
                   END,
                   CASE
                       WHEN LOWER(COALESCE(a.suggested_priority, 'medium')) IN ('critical', 'urgent', 'high') THEN 'high'
                       WHEN LOWER(COALESCE(a.suggested_priority, 'medium')) = 'low' THEN 'low'
                       ELSE 'medium'
                   END
            FROM reports r
            LEFT JOIN report_ai_analyses a ON a.report_id = r.report_id
            LEFT JOIN institution_report_workflow w ON w.report_id = r.report_id
            WHERE r.assigned_institution_id IS NOT NULL AND w.report_id IS NULL
        `);
        console.log("Applied priority deadlines to assigned reports.");
    } finally {
        await db.end();
    }
}

main().catch(error => {
    console.error("Unable to migrate the admin and institution dashboard schema:", error.sqlMessage || error.message || error.code);
    process.exitCode = 1;
});
