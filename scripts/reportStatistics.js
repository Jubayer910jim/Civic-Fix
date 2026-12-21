"use strict";

let schemaPromise;

async function ensureReportStatisticsSchema(db) {
    if (!schemaPromise) {
        schemaPromise = (async () => {
            await db.query(`CREATE TABLE IF NOT EXISTS public_report_statistics (
                statistics_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
                total_submitted BIGINT UNSIGNED NOT NULL DEFAULT 0,
                total_fixed BIGINT UNSIGNED NOT NULL DEFAULT 0,
                initialized_at DATETIME NULL,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                CONSTRAINT chk_public_report_statistics_singleton CHECK (statistics_id = 1)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
            await db.query(`CREATE TABLE IF NOT EXISTS public_report_statistics_resolutions (
                report_id INT UNSIGNED NOT NULL PRIMARY KEY,
                counted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
            await db.query(`CREATE TABLE IF NOT EXISTS report_submission_idempotency (
                user_id INT UNSIGNED NOT NULL,
                request_key VARCHAR(100) NOT NULL,
                report_id INT UNSIGNED NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (user_id, request_key),
                KEY idx_report_submission_idempotency_report (report_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
        })().catch(error => {
            schemaPromise = null;
            throw error;
        });
    }
    return schemaPromise;
}

async function initializeReportStatistics(connection) {
    await connection.query("INSERT IGNORE INTO public_report_statistics (statistics_id) VALUES (1)");
    const [[statistics]] = await connection.query(
        "SELECT initialized_at FROM public_report_statistics WHERE statistics_id = 1 FOR UPDATE"
    );
    if (statistics?.initialized_at) return;

    // Keep a per-citizen submission ledger independent of live report rows.
    // Deleted reports stay counted here, while their report data is permanently removed.
    await connection.query(
        `INSERT IGNORE INTO report_submission_idempotency (user_id, request_key, report_id, created_at)
         SELECT user_id, CONCAT('legacy-', report_id), report_id, created_at
         FROM reports WHERE user_id IS NOT NULL`
    );

    const [[historical]] = await connection.query(
        `SELECT COUNT(*) AS total_submitted,
                COALESCE(SUM(LOWER(status) IN ('resolved', 'closed')), 0) AS total_fixed
         FROM reports`
    );
    await connection.query(
        `INSERT IGNORE INTO public_report_statistics_resolutions (report_id)
         SELECT report_id FROM reports WHERE LOWER(status) IN ('resolved', 'closed')`
    );
    await connection.query(
        `UPDATE public_report_statistics
         SET total_submitted = ?, total_fixed = ?, initialized_at = CURRENT_TIMESTAMP
         WHERE statistics_id = 1 AND initialized_at IS NULL`,
        [Number(historical.total_submitted || 0), Number(historical.total_fixed || 0)]
    );
}

async function incrementSubmitted(connection) {
    await connection.query(
        "UPDATE public_report_statistics SET total_submitted = total_submitted + 1 WHERE statistics_id = 1"
    );
}

async function incrementFixedOnce(connection, reportId) {
    const [insert] = await connection.query(
        "INSERT IGNORE INTO public_report_statistics_resolutions (report_id) VALUES (?)",
        [reportId]
    );
    if (insert.affectedRows > 0) {
        await connection.query(
            "UPDATE public_report_statistics SET total_fixed = total_fixed + 1 WHERE statistics_id = 1"
        );
        return true;
    }
    return false;
}

module.exports = {
    ensureReportStatisticsSchema,
    initializeReportStatistics,
    incrementSubmitted,
    incrementFixedOnce
};
