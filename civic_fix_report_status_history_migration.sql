-- Run once in phpMyAdmin with civic_fix selected.
-- Do not backfill old reports: historical events are only recorded from implementation onward.
CREATE TABLE IF NOT EXISTS report_status_history (
 history_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 report_id INT(10) UNSIGNED NOT NULL,
 old_status VARCHAR(40) NULL,
 new_status VARCHAR(40) NOT NULL,
 actor_user_id INT(10) UNSIGNED NULL,
 actor_role VARCHAR(30) NOT NULL,
 action_label VARCHAR(120) NOT NULL,
 remarks TEXT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(history_id),
 KEY idx_report_status_history_report_time(report_id,created_at,history_id),
 KEY idx_report_status_history_actor(actor_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Give older reports a truthful submission baseline where no history exists.
-- Their later historical status changes cannot be reconstructed and are not invented.
INSERT INTO report_status_history
    (report_id, old_status, new_status, actor_user_id, actor_role, action_label, remarks, created_at)
SELECT r.report_id, NULL, 'pending', r.user_id, 'citizen',
       'Complaint submitted', 'Original submission record; earlier status changes were not tracked.',
       r.created_at
FROM reports r
WHERE NOT EXISTS (
    SELECT 1 FROM report_status_history h WHERE h.report_id = r.report_id
);
