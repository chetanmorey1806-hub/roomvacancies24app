-- Reports, verification, reviews and the admin panel.
ALTER TABLE users MODIFY role ENUM('student','moderator','admin') NOT NULL DEFAULT 'student';
ALTER TABLE users ADD COLUMN suspended_reason VARCHAR(500) NULL AFTER status;

-- college_email is stored only after the code sent to it was entered
ALTER TABLE student_profiles
  ADD COLUMN college_email VARCHAR(120) NULL AFTER college_id,
  ADD COLUMN college_email_verified_at DATETIME NULL AFTER college_email,
  ADD COLUMN id_verified_at DATETIME NULL AFTER college_email_verified_at,
  ADD UNIQUE KEY uq_college_email (college_email);
ALTER TABLE otp_verifications
  MODIFY channel ENUM('email','mobile','college_email') NOT NULL DEFAULT 'email',
  ADD COLUMN target VARCHAR(120) NULL AFTER channel;

-- what the admin told the student when the room was rejected
ALTER TABLE room_listings ADD COLUMN review_note VARCHAR(500) NULL AFTER status;
ALTER TABLE reviews ADD COLUMN admin_note VARCHAR(500) NULL AFTER status;

-- active_key is NULL for closed reports, so a student can have one open report per target
ALTER TABLE reports
  ADD COLUMN admin_note VARCHAR(500) NULL AFTER status,
  ADD COLUMN active_key TINYINT GENERATED ALWAYS AS (IF(status IN ('open','investigating'), 1, NULL)) STORED,
  ADD UNIQUE KEY uq_report_active (reporter_id, target_type, target_id, active_key);

CREATE TABLE app_settings (
  name VARCHAR(40) NOT NULL PRIMARY KEY,
  value VARCHAR(300) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
INSERT INTO app_settings (name, value) VALUES ('listing_approval', '0'), ('support_email', ''), ('support_phone', '');
