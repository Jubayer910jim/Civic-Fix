-- Civic Fix sender identity: store institution logos against the real institution record.
-- Safe to run repeatedly on MySQL 8 / MariaDB versions supporting prepared DDL.
SET @has_logo_url := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'institutions'
      AND COLUMN_NAME = 'logo_url'
);
SET @logo_sql := IF(
    @has_logo_url = 0,
    'ALTER TABLE institutions ADD COLUMN logo_url VARCHAR(500) NULL AFTER institution_name',
    'SELECT 1'
);
PREPARE logo_stmt FROM @logo_sql;
EXECUTE logo_stmt;
DEALLOCATE PREPARE logo_stmt;

-- Populate logo_url only with official, verified image URLs for the matching institution.
-- Leave it NULL when no verified logo is available; the UI will show initials instead.
