"use strict";

let initializationPromise = null;

async function ensureCitizenPointAwards(db) {
    if (!initializationPromise) {
        initializationPromise = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS citizen_point_awards (
                    report_id INT UNSIGNED NOT NULL,
                    user_id INT UNSIGNED NOT NULL,
                    points SMALLINT UNSIGNED NOT NULL DEFAULT 10,
                    awarded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (report_id),
                    KEY idx_citizen_point_awards_user (user_id, awarded_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            await db.query(`
                INSERT IGNORE INTO citizen_point_awards (report_id, user_id, points, awarded_at)
                SELECT r.report_id, r.user_id, 10, COALESCE(r.updated_at, r.created_at, CURRENT_TIMESTAMP)
                FROM reports r
                WHERE r.user_id IS NOT NULL
                  AND LOWER(r.status) IN ('in_progress', 'resolved', 'closed')
            `);
        })().catch(error => {
            initializationPromise = null;
            throw error;
        });
    }
    return initializationPromise;
}

async function awardCitizenPointsForReport(connection, reportId) {
    await connection.query(`
        INSERT IGNORE INTO citizen_point_awards (report_id, user_id, points)
        SELECT r.report_id, r.user_id, 10
        FROM reports r
        WHERE r.report_id = ?
          AND r.user_id IS NOT NULL
          AND LOWER(r.status) IN ('in_progress', 'resolved', 'closed')
    `, [reportId]);
}

module.exports = { ensureCitizenPointAwards, awardCitizenPointsForReport };
