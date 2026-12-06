-- One institution resolution note per completed case.
CREATE TABLE IF NOT EXISTS institution_report_resolution_notes (
    report_id INT UNSIGNED NOT NULL,
    institution_id INT UNSIGNED NOT NULL,
    resolution_note TEXT NOT NULL,
    created_by_user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (report_id),
    KEY idx_institution_resolution_notes_institution (institution_id, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
