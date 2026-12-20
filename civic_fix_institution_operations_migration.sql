-- Institution operations suite. Apply once to the civic_fix database.
CREATE TABLE IF NOT EXISTS institution_field_officers (
  officer_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id INT UNSIGNED NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(190) NULL,
  designation VARCHAR(100) NULL,
  service_area VARCHAR(190) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (officer_id),
  KEY idx_officers_institution (institution_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS institution_report_officers (
  report_id INT UNSIGNED NOT NULL,
  institution_id INT UNSIGNED NOT NULL,
  officer_id INT UNSIGNED NOT NULL,
  assigned_by_user_id INT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (report_id),
  KEY idx_report_officers_officer (officer_id, assigned_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS institution_field_inspections (
  inspection_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id INT UNSIGNED NOT NULL,
  institution_id INT UNSIGNED NOT NULL,
  officer_id INT UNSIGNED NULL,
  inspected_by_user_id INT UNSIGNED NOT NULL,
  inspection_status ENUM('scheduled','completed','blocked','follow_up') NOT NULL DEFAULT 'completed',
  notes TEXT NOT NULL,
  evidence_url VARCHAR(1000) NULL,
  inspected_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (inspection_id),
  KEY idx_inspections_report (report_id, inspected_at),
  KEY idx_inspections_institution (institution_id, inspected_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS institution_sla_policies (
  policy_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id INT UNSIGNED NOT NULL,
  priority VARCHAR(30) NOT NULL,
  target_days SMALLINT UNSIGNED NOT NULL,
  warning_days SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  escalation_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  updated_by_user_id INT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (policy_id),
  UNIQUE KEY uq_institution_sla_priority (institution_id, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS institution_report_escalations (
  escalation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id INT UNSIGNED NOT NULL,
  institution_id INT UNSIGNED NOT NULL,
  escalation_level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (escalation_id),
  UNIQUE KEY uq_report_escalation_level (report_id, escalation_level),
  KEY idx_escalation_institution (institution_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS citizen_resolution_feedback (
  feedback_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_id INT UNSIGNED NOT NULL,
  citizen_user_id INT UNSIGNED NOT NULL,
  institution_id INT UNSIGNED NOT NULL,
  decision ENUM('confirmed','disputed') NOT NULL,
  message VARCHAR(2000) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (feedback_id),
  KEY idx_resolution_feedback_report (report_id, created_at),
  KEY idx_resolution_feedback_citizen (citizen_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
