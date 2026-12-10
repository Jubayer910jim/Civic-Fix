CREATE TABLE IF NOT EXISTS citizen_point_awards (
    report_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    points SMALLINT UNSIGNED NOT NULL DEFAULT 10,
    awarded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (report_id),
    KEY idx_citizen_point_awards_user (user_id, awarded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill eligible reports that still exist. INSERT IGNORE avoids awarding twice.
INSERT IGNORE INTO citizen_point_awards (report_id, user_id, points, awarded_at)
SELECT r.report_id, r.user_id, 10, COALESCE(r.updated_at, r.created_at, CURRENT_TIMESTAMP)
FROM reports r
WHERE r.user_id IS NOT NULL
  AND LOWER(r.status) IN ('in_progress', 'resolved', 'closed');
