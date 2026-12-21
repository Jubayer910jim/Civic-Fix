-- Allow institution progress and resolution comments to include photo attachments.
-- Store the public image URLs as a JSON array in a TEXT column.
SET @comment_images_column_exists = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'report_comments'
      AND COLUMN_NAME = 'comment_image_urls'
);
SET @comment_images_sql = IF(
    @comment_images_column_exists = 0,
    'ALTER TABLE report_comments ADD COLUMN comment_image_urls TEXT NULL AFTER comment_text',
    'SELECT ''comment_image_urls already exists'' AS migration_status'
);
PREPARE comment_images_stmt FROM @comment_images_sql;
EXECUTE comment_images_stmt;
DEALLOCATE PREPARE comment_images_stmt;
