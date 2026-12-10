-- Civic Fix AI report validation and multimodal image review fields.
-- Safe to run repeatedly after the admin portal migration.

ALTER TABLE admin_ai_suggestions
    MODIFY COLUMN created_by_user_id INT UNSIGNED NULL;

SET @ai_validation_columns = (
    SELECT GROUP_CONCAT(required_columns.add_clause ORDER BY required_columns.sort_order SEPARATOR ', ')
    FROM (
        SELECT 1 AS sort_order, 'suspicion_score' AS column_name,
               'ADD COLUMN suspicion_score TINYINT UNSIGNED NOT NULL DEFAULT 0' AS add_clause
        UNION ALL SELECT 2, 'suspicion_category',
               'ADD COLUMN suspicion_category VARCHAR(50) NOT NULL DEFAULT ''none'''
        UNION ALL SELECT 3, 'description_quality_score',
               'ADD COLUMN description_quality_score TINYINT UNSIGNED NULL'
        UNION ALL SELECT 4, 'is_meaningful',
               'ADD COLUMN is_meaningful TINYINT(1) NULL'
        UNION ALL SELECT 5, 'is_relevant',
               'ADD COLUMN is_relevant TINYINT(1) NULL'
        UNION ALL SELECT 6, 'missing_information',
               'ADD COLUMN missing_information JSON NULL'
        UNION ALL SELECT 7, 'recommendation',
               'ADD COLUMN recommendation VARCHAR(30) NOT NULL DEFAULT ''admin_review'''
        UNION ALL SELECT 8, 'image_analysis_summary',
               'ADD COLUMN image_analysis_summary TEXT NULL'
        UNION ALL SELECT 9, 'image_overall_relevance_score',
               'ADD COLUMN image_overall_relevance_score TINYINT UNSIGNED NULL'
        UNION ALL SELECT 10, 'image_match_score',
               'ADD COLUMN image_match_score TINYINT UNSIGNED NULL'
        UNION ALL SELECT 11, 'image_issue_visible',
               'ADD COLUMN image_issue_visible TINYINT(1) NULL'
    ) AS required_columns
    LEFT JOIN information_schema.columns existing_column
        ON existing_column.table_schema = DATABASE()
       AND existing_column.table_name = 'admin_ai_suggestions'
       AND existing_column.column_name = required_columns.column_name
    WHERE existing_column.column_name IS NULL
);

SET @ai_validation_alter = IF(
    @ai_validation_columns IS NULL,
    'SELECT 1',
    CONCAT('ALTER TABLE `admin_ai_suggestions` ', @ai_validation_columns)
);

PREPARE ai_validation_statement FROM @ai_validation_alter;
EXECUTE ai_validation_statement;
DEALLOCATE PREPARE ai_validation_statement;
