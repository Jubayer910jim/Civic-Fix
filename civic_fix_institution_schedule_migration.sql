-- Institution work schedules and one-time overdue notification tracking.
-- Apply this migration to the civic_fix database before deploying the code.
CREATE TABLE IF NOT EXISTS institution_report_schedules (
    report_id INT UNSIGNED NOT NULL,
    institution_id INT UNSIGNED NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_by_user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    overdue_notified_at DATETIME NULL,
    PRIMARY KEY (report_id),
    KEY idx_institution_schedule_due (end_date, overdue_notified_at),
    KEY idx_institution_schedule_institution (institution_id, end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
