-- Lets a student stop notification emails. Verification and password emails are always sent.
ALTER TABLE student_profiles ADD COLUMN email_notifications BOOLEAN NOT NULL DEFAULT TRUE AFTER show_profile;
ALTER TABLE notifications ADD COLUMN group_key VARCHAR(60) NULL AFTER link;
