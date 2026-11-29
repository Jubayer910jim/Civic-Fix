-- Run once in phpMyAdmin with the civic_fix database selected.
-- Stores durable audit events for changes made in the admin portal.
CREATE TABLE IF NOT EXISTS admin_activity_logs (
    activity_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_user_id INT(10) UNSIGNED NOT NULL,
    action VARCHAR(40) NOT NULL,
    report_id INT(10) UNSIGNED NULL,
    description VARCHAR(500) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (activity_id),
    KEY idx_admin_activity_created (created_at),
    KEY idx_admin_activity_report (report_id),
    KEY idx_admin_activity_user (admin_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Latest Groq classification and photo review for each citizen report.
-- AI suggestions never change the report status or replace an admin decision.
CREATE TABLE IF NOT EXISTS report_ai_analyses (
    analysis_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    report_id BIGINT UNSIGNED NOT NULL,
    provider VARCHAR(40) NOT NULL DEFAULT 'groq',
    model VARCHAR(100) NOT NULL,
    analysis_status ENUM('pending', 'complete', 'failed') NOT NULL DEFAULT 'pending',
    suggested_category VARCHAR(100) NULL,
    suggested_institution_name VARCHAR(150) NULL,
    suggested_priority VARCHAR(30) NULL,
    confidence_score TINYINT UNSIGNED NULL,
    is_suspicious TINYINT(1) NOT NULL DEFAULT 0,
    is_possible_duplicate TINYINT(1) NOT NULL DEFAULT 0,
    suggested_duplicate_report_id BIGINT UNSIGNED NULL,
    explanation TEXT NULL,
    image_analysis_summary TEXT NULL,
    image_overall_relevance TINYINT UNSIGNED NULL,
    image_confidence_score TINYINT UNSIGNED NULL,
    image_analysis_status VARCHAR(30) NOT NULL DEFAULT 'not_provided',
    error_message VARCHAR(500) NULL,
    analyzed_at DATETIME NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (analysis_id),
    UNIQUE KEY uq_report_ai_analyses_report (report_id),
    KEY idx_report_ai_analyses_status (analysis_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add the new suggestion field to installations that already have the AI table.
SET @civic_fix_add_ai_institution_sql = IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'report_ai_analyses'
       AND COLUMN_NAME = 'suggested_institution_name') = 0,
    'ALTER TABLE report_ai_analyses ADD COLUMN suggested_institution_name VARCHAR(150) NULL AFTER suggested_category',
    'SELECT 1'
);
PREPARE civic_fix_add_ai_institution_stmt FROM @civic_fix_add_ai_institution_sql;
EXECUTE civic_fix_add_ai_institution_stmt;
DEALLOCATE PREPARE civic_fix_add_ai_institution_stmt;

SET @civic_fix_add_ai_duplicate_sql = IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'report_ai_analyses'
       AND COLUMN_NAME = 'suggested_duplicate_report_id') = 0,
    'ALTER TABLE report_ai_analyses ADD COLUMN suggested_duplicate_report_id BIGINT UNSIGNED NULL AFTER is_possible_duplicate',
    'SELECT 1'
);
PREPARE civic_fix_add_ai_duplicate_stmt FROM @civic_fix_add_ai_duplicate_sql;
EXECUTE civic_fix_add_ai_duplicate_stmt;
DEALLOCATE PREPARE civic_fix_add_ai_duplicate_stmt;

-- Admin-confirmed duplicate report groups. Each report can belong to one group;
-- groups are merged when admins confirm links between existing groups.
CREATE TABLE IF NOT EXISTS report_duplicate_groups (
    duplicate_group_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    confirmed_by_admin_id INT UNSIGNED NULL,
    confirmed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (duplicate_group_id),
    KEY idx_duplicate_groups_confirmed (confirmed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS report_duplicate_group_members (
    duplicate_group_id BIGINT UNSIGNED NOT NULL,
    report_id BIGINT UNSIGNED NOT NULL,
    added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (duplicate_group_id, report_id),
    UNIQUE KEY uq_duplicate_group_report (report_id),
    KEY idx_duplicate_group_members_group (duplicate_group_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
