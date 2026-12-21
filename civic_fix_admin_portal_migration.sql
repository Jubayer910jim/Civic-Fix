-- Civic Fix admin moderation, assignments, announcements, and Grok suggestions.
-- Run this against the civic_fix database before npm run seed:admin.

-- Enable explicit suspended accounts and role-targeted admin announcements.
-- Include the users primary key in the predicate so MySQL Workbench safe-update mode allows this backfill.
UPDATE users
SET account_status = 'pending'
WHERE user_id > 0
  AND (account_status IS NULL OR account_status = '');
ALTER TABLE users MODIFY COLUMN account_status VARCHAR(30) NOT NULL DEFAULT 'pending';

CREATE TABLE IF NOT EXISTS admin_blocked_accounts (
    user_id INT UNSIGNED NOT NULL,
    blocked_by_user_id INT UNSIGNED NOT NULL,
    block_reason VARCHAR(1000) NULL,
    blocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    KEY idx_admin_blocked_by (blocked_by_user_id, blocked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_user_account_actions (
    action_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_user_id INT UNSIGNED NOT NULL,
    target_user_id INT UNSIGNED NOT NULL,
    action_type ENUM('block', 'unblock', 'deactivate') NOT NULL,
    reason VARCHAR(1000) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (action_id),
    KEY idx_admin_user_actions_target (target_user_id, created_at),
    KEY idx_admin_user_actions_admin (admin_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_report_assignments (
    report_id INT UNSIGNED NOT NULL,
    institution_id INT UNSIGNED NOT NULL,
    priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
    assigned_by_user_id INT UNSIGNED NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (report_id),
    KEY idx_admin_assignments_institution (institution_id, assigned_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_report_actions (
    action_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    report_id INT UNSIGNED NOT NULL,
    admin_user_id INT UNSIGNED NOT NULL,
    action_type VARCHAR(40) NOT NULL,
    reason TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (action_id),
    KEY idx_admin_actions_report (report_id, created_at),
    KEY idx_admin_actions_admin (admin_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_report_duplicates (
    duplicate_link_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    report_id INT UNSIGNED NOT NULL,
    duplicate_report_id INT UNSIGNED NOT NULL,
    linked_by_user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (duplicate_link_id),
    UNIQUE KEY uq_admin_duplicate_pair (report_id, duplicate_report_id),
    KEY idx_admin_duplicates_other (duplicate_report_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_ai_suggestions (
    suggestion_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    report_id INT UNSIGNED NOT NULL,
    model_name VARCHAR(80) NOT NULL,
    suggested_category VARCHAR(100) NULL,
    suggested_priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
    suggested_institution_id INT UNSIGNED NULL,
    confidence_score DECIMAL(5,2) NULL,
    is_suspicious TINYINT(1) NOT NULL DEFAULT 0,
    is_possible_duplicate TINYINT(1) NOT NULL DEFAULT 0,
    possible_duplicate_report_id INT UNSIGNED NULL,
    explanation TEXT NULL,
    created_by_user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (suggestion_id),
    KEY idx_admin_ai_report_latest (report_id, suggestion_id),
    KEY idx_admin_ai_flags (is_suspicious, is_possible_duplicate)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_announcements (
    announcement_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    audience ENUM('all', 'citizen', 'institution', 'authority', 'admin', 'user') NOT NULL,
    recipient_user_id INT UNSIGNED NULL,
    report_id INT UNSIGNED NULL,
    is_manual TINYINT(1) NOT NULL DEFAULT 0,
    created_by_user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id),
    KEY idx_admin_announcements_audience (audience, created_at),
    KEY idx_admin_announcements_recipient (recipient_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add the explicit manual-announcement marker to databases created before this migration update.
SET @has_manual_announcement_flag = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'admin_announcements'
      AND COLUMN_NAME = 'is_manual'
);
SET @add_manual_announcement_flag_sql = IF(
    @has_manual_announcement_flag = 0,
    'ALTER TABLE admin_announcements ADD COLUMN is_manual TINYINT(1) NOT NULL DEFAULT 0 AFTER report_id',
    'SELECT 1'
);
PREPARE add_manual_announcement_flag_stmt FROM @add_manual_announcement_flag_sql;
EXECUTE add_manual_announcement_flag_stmt;
DEALLOCATE PREPARE add_manual_announcement_flag_stmt;

-- Preserve the one verified, manually published announcement from the existing live feed.
UPDATE admin_announcements
SET is_manual = 1
WHERE announcement_id = 28
  AND title = 'stay Tuned for updates'
  AND message = 'Coming soon'
  AND audience = 'all'
  AND report_id IS NULL;

ALTER TABLE admin_announcements MODIFY COLUMN audience ENUM('all', 'citizen', 'institution', 'authority', 'admin', 'user') NOT NULL;

CREATE TABLE IF NOT EXISTS admin_announcement_reads (
    announcement_id BIGINT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id, user_id),
    KEY idx_admin_announcement_reads_user (user_id, read_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_rule_settings (
    rule_key VARCHAR(40) NOT NULL,
    settings_json JSON NOT NULL,
    updated_by_user_id INT UNSIGNED NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (rule_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO admin_rule_settings (rule_key, settings_json)
VALUES ('default', JSON_OBJECT(
    'defaultPriority', 'medium',
    'highPriorityKeywords', 'danger,urgent,emergency,collapse,flood,electric shock,fire',
    'routingRules', 'water,leak,sewer=WASA\nroad,drain,garbage,street=City Corporation\nelectric,power,line=Pollibiddut'
));
