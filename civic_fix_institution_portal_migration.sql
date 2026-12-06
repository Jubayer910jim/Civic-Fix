-- Run once with civic_fix selected in phpMyAdmin.
-- The seed command creates the three fixed institution accounts, hashes their
-- generated passwords, and links each account to its institution row.

ALTER TABLE users
    MODIFY role VARCHAR(32) NOT NULL DEFAULT 'citizen';

CREATE TABLE IF NOT EXISTS institutions (
    institution_id INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
    institution_name VARCHAR(150) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (institution_id),
    UNIQUE KEY uq_institutions_name (institution_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS institution_user_accounts (
    user_id INT(10) UNSIGNED NOT NULL,
    institution_id INT(10) UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    KEY idx_institution_user_accounts_institution (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    END;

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
WHERE r.assigned_institution_id IS NOT NULL AND w.report_id IS NULL;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_duplicate_group_members (
    duplicate_group_id INT(10) UNSIGNED NOT NULL,
    report_id INT(10) UNSIGNED NOT NULL,
    PRIMARY KEY (duplicate_group_id, report_id),
    UNIQUE KEY uq_report_duplicate_group_member (report_id),
    CONSTRAINT fk_report_duplicate_group_members_group
        FOREIGN KEY (duplicate_group_id) REFERENCES report_duplicate_groups (duplicate_group_id) ON DELETE CASCADE,
    CONSTRAINT fk_report_duplicate_group_members_report
        FOREIGN KEY (report_id) REFERENCES reports (report_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- This migration is safe to rerun if the institution portal tables already exist.
-- Then run: npm run seed:institutions
