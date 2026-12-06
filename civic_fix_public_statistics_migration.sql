-- Civic Fix permanent homepage report totals.
-- The server initializes an empty statistics row from the reports that still
-- exist the first time the public statistics endpoint or a report mutation runs.

CREATE TABLE IF NOT EXISTS public_report_statistics (
    statistics_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    total_submitted BIGINT UNSIGNED NOT NULL DEFAULT 0,
    total_fixed BIGINT UNSIGNED NOT NULL DEFAULT 0,
    initialized_at DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_public_report_statistics_singleton CHECK (statistics_id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS public_report_statistics_resolutions (
    report_id INT UNSIGNED NOT NULL PRIMARY KEY,
    counted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_submission_idempotency (
    user_id INT UNSIGNED NOT NULL,
    request_key VARCHAR(100) NOT NULL,
    report_id INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, request_key),
    KEY idx_report_submission_idempotency_report (report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
