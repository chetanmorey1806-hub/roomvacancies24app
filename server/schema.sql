-- RoomVacancy24 baseline schema (MySQL 8+).
-- Applied once by `npm run migrate`, which records it in schema_migrations.
-- Do not edit after it has been applied: add a numbered file in migrations/ instead.
-- To import by hand, select the roomvacancy24 database in phpMyAdmin first.

-- is_curated = added by migration or admin; FALSE = typed in by a student
CREATE TABLE cities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  state VARCHAR(60) NOT NULL DEFAULT 'Maharashtra',
  country VARCHAR(60) NOT NULL DEFAULT 'India',
  lat DECIMAL(9,6) NULL,
  lng DECIMAL(9,6) NULL,
  is_curated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cities (name, state)
) ENGINE=InnoDB;

CREATE TABLE areas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  is_curated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_areas (city_id, name),
  CONSTRAINT fk_areas_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE colleges (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  city_id INT UNSIGNED NULL,
  email_domain VARCHAR(100) NULL,
  is_curated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_colleges (name),
  CONSTRAINT fk_colleges_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- email and mobile become NULL when an account is deleted, so they can be registered again
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(120) NULL,
  mobile CHAR(10) NULL,
  password_hash VARCHAR(72) NOT NULL,
  role ENUM('student','admin') NOT NULL DEFAULT 'student',
  status ENUM('active','suspended','deactivated','deleted') NOT NULL DEFAULT 'active',
  email_verified_at DATETIME NULL,
  mobile_verified_at DATETIME NULL,
  last_login_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_mobile (mobile),
  KEY idx_users_role_status (role, status)
) ENGINE=InnoDB;

CREATE TABLE student_profiles (
  user_id INT UNSIGNED PRIMARY KEY,
  full_name VARCHAR(80) NOT NULL,
  photo VARCHAR(60) NULL,
  gender ENUM('male','female','other') NULL,
  date_of_birth DATE NULL,
  college_id INT UNSIGNED NULL,
  course VARCHAR(80) NULL,
  branch VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  city_id INT UNSIGNED NULL,
  preferred_location VARCHAR(120) NULL,
  monthly_budget INT UNSIGNED NULL,
  food_preference ENUM('veg','nonveg','any') NULL,
  room_type_preference VARCHAR(20) NULL,
  preferred_roommate_gender ENUM('male','female','any') NULL,
  lifestyle VARCHAR(300) NULL,
  about VARCHAR(600) NULL,
  show_profile BOOLEAN NOT NULL DEFAULT TRUE,
  terms_accepted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_profiles_budget (monthly_budget),
  CONSTRAINT fk_student_profiles_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_student_profiles_college_id FOREIGN KEY (college_id) REFERENCES colleges (id) ON DELETE SET NULL,
  CONSTRAINT fk_student_profiles_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- One row per signed-in device
CREATE TABLE refresh_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_token (token_hash),
  KEY idx_refresh_expiry (expires_at),
  CONSTRAINT fk_refresh_tokens_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE otp_verifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  channel ENUM('email','mobile') NOT NULL DEFAULT 'email',
  code_hash CHAR(64) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_otp_user (user_id, channel, id),
  CONSTRAINT fk_otp_verifications_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reset_token (token_hash),
  CONSTRAINT fk_password_reset_tokens_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE room_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(20) NOT NULL,
  name VARCHAR(40) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE room_amenities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(30) NOT NULL,
  name VARCHAR(40) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_amenities_slug (slug)
) ENGINE=InnoDB;

-- rent is per person per month. City, area and rent may be NULL only in drafts.
-- A listing past expires_at counts as expired; no job has to change its status.
CREATE TABLE room_listings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(11) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  title VARCHAR(100) NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  furnishing ENUM('unfurnished','semi','full') NOT NULL DEFAULT 'unfurnished',
  preferred_gender ENUM('male','female','any') NOT NULL DEFAULT 'any',
  available_beds TINYINT UNSIGNED NOT NULL DEFAULT 1,
  current_roommates TINYINT UNSIGNED NOT NULL DEFAULT 0,
  city_id INT UNSIGNED NULL,
  area_id INT UNSIGNED NULL,
  street VARCHAR(200) NOT NULL DEFAULT '',
  postal_code CHAR(6) NOT NULL DEFAULT '',
  lat DECIMAL(9,6) NULL,
  lng DECIMAL(9,6) NULL,
  show_exact_location BOOLEAN NOT NULL DEFAULT FALSE,
  share_mobile BOOLEAN NOT NULL DEFAULT FALSE,
  college_id INT UNSIGNED NULL,
  college_distance_km DECIMAL(4,1) NULL,
  rent INT UNSIGNED NULL,
  deposit INT UNSIGNED NOT NULL DEFAULT 0,
  maintenance INT UNSIGNED NOT NULL DEFAULT 0,
  electricity INT UNSIGNED NOT NULL DEFAULT 0,
  water INT UNSIGNED NOT NULL DEFAULT 0,
  brokerage INT UNSIGNED NOT NULL DEFAULT 0,
  other_charges INT UNSIGNED NOT NULL DEFAULT 0,
  food_preference ENUM('veg','nonveg','any') NOT NULL DEFAULT 'any',
  smoking ENUM('allowed','not_allowed','any') NOT NULL DEFAULT 'any',
  sleep_schedule ENUM('early','late','any') NOT NULL DEFAULT 'any',
  tenant_type ENUM('student','working','any') NOT NULL DEFAULT 'student',
  available_from DATE NULL,
  expires_at DATE NULL,
  status ENUM('draft','pending','active','paused','filled','rejected') NOT NULL DEFAULT 'draft',
  verified_at DATETIME NULL,
  published_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_listings_public (public_id),
  KEY idx_listings_search (status, deleted_at, city_id, rent),
  KEY idx_listings_owner (user_id, deleted_at),
  CONSTRAINT fk_room_listings_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_room_listings_category_id FOREIGN KEY (category_id) REFERENCES room_categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_room_listings_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE RESTRICT,
  CONSTRAINT fk_room_listings_area_id FOREIGN KEY (area_id) REFERENCES areas (id) ON DELETE RESTRICT,
  CONSTRAINT fk_room_listings_college_id FOREIGN KEY (college_id) REFERENCES colleges (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Photos and videos. The first image by sort_order is the featured one.
CREATE TABLE room_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  listing_id INT UNSIGNED NOT NULL,
  file_name VARCHAR(60) NOT NULL,
  media_type ENUM('image','video') NOT NULL DEFAULT 'image',
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_images_listing (listing_id, sort_order),
  CONSTRAINT fk_room_images_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE listing_amenities (
  listing_id INT UNSIGNED NOT NULL,
  amenity_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (listing_id, amenity_id),
  CONSTRAINT fk_listing_amenities_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_listing_amenities_amenity_id FOREIGN KEY (amenity_id) REFERENCES room_amenities (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE saved_rooms (
  user_id INT UNSIGNED NOT NULL,
  listing_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, listing_id),
  CONSTRAINT fk_saved_rooms_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_rooms_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE recent_views (
  user_id INT UNSIGNED NOT NULL,
  listing_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, listing_id),
  KEY idx_recent (user_id, updated_at),
  CONSTRAINT fk_recent_views_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_recent_views_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE roommate_preferences (
  user_id INT UNSIGNED PRIMARY KEY,
  city_id INT UNSIGNED NULL,
  area VARCHAR(80) NULL,
  monthly_budget INT UNSIGNED NULL,
  room_type VARCHAR(20) NULL,
  gender_preference ENUM('male','female','any') NOT NULL DEFAULT 'any',
  food ENUM('veg','nonveg','any') NULL,
  smoking ENUM('yes','no') NULL,
  sleep_schedule ENUM('early','late') NULL,
  cleanliness TINYINT UNSIGNED NULL,
  study_schedule VARCHAR(40) NULL,
  work_schedule VARCHAR(40) NULL,
  hobbies VARCHAR(300) NULL,
  move_in_date DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_prefs_city (city_id, is_active),
  CONSTRAINT fk_roommate_preferences_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_roommate_preferences_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- active_key is NULL for closed requests, so only one open request per pair is possible
CREATE TABLE roommate_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sender_id INT UNSIGNED NOT NULL,
  receiver_id INT UNSIGNED NOT NULL,
  message VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('pending','accepted','rejected','cancelled') NOT NULL DEFAULT 'pending',
  active_key TINYINT GENERATED ALWAYS AS (IF(status IN ('pending','accepted'), 1, NULL)) STORED,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roommate_active (sender_id, receiver_id, active_key),
  KEY idx_roommate_receiver (receiver_id, status),
  CONSTRAINT fk_roommate_requests_sender_id FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_roommate_requests_receiver_id FOREIGN KEY (receiver_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- pair_key is smallerUserId:largerUserId
CREATE TABLE conversations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  listing_id INT UNSIGNED NULL,
  pair_key VARCHAR(25) NOT NULL,
  last_message_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_conversation_pair (pair_key),
  CONSTRAINT fk_conversations_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE conversation_members (
  conversation_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (conversation_id, user_id),
  KEY idx_members_user (user_id),
  CONSTRAINT fk_conversation_members_conversation_id FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_conversation_members_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT UNSIGNED NOT NULL,
  sender_id INT UNSIGNED NOT NULL,
  body VARCHAR(2000) NOT NULL DEFAULT '',
  image VARCHAR(60) NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_messages_conversation (conversation_id, id),
  CONSTRAINT fk_messages_conversation_id FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender_id FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE room_visit_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  listing_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  kind ENUM('interest','visit') NOT NULL,
  message VARCHAR(500) NOT NULL DEFAULT '',
  visit_at DATETIME NULL,
  suggested_at DATETIME NULL,
  status ENUM('pending','accepted','rejected','visit_scheduled','completed','cancelled') NOT NULL DEFAULT 'pending',
  is_selected BOOLEAN NOT NULL DEFAULT FALSE,
  active_key TINYINT GENERATED ALWAYS AS (IF(status IN ('pending','accepted','visit_scheduled'), 1, NULL)) STORED,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_visit_active (listing_id, student_id, active_key),
  KEY idx_visits_student (student_id, status),
  CONSTRAINT fk_room_visit_requests_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_room_visit_requests_student_id FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE expenses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  created_by INT UNSIGNED NOT NULL,
  paid_by INT UNSIGNED NOT NULL,
  category ENUM('rent','deposit','electricity','grocery','wifi','water','maintenance','cleaning','other') NOT NULL,
  title VARCHAR(100) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  spent_on DATE NOT NULL,
  due_on DATE NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_expenses_creator (created_by, spent_on),
  CONSTRAINT fk_expenses_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_expenses_paid_by FOREIGN KEY (paid_by) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE expense_participants (
  expense_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  share DECIMAL(10,2) NOT NULL,
  paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (expense_id, user_id),
  KEY idx_participants_user (user_id, paid_at),
  CONSTRAINT fk_expense_participants_expense_id FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
  CONSTRAINT fk_expense_participants_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  author_id INT UNSIGNED NOT NULL,
  listing_id INT UNSIGNED NULL,
  subject_user_id INT UNSIGNED NULL,
  visit_request_id INT UNSIGNED NULL,
  rating TINYINT UNSIGNED NOT NULL,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_listing (author_id, listing_id),
  UNIQUE KEY uq_review_user (author_id, subject_user_id),
  CONSTRAINT chk_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_reviews_author_id FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_subject_user_id FOREIGN KEY (subject_user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_visit_request_id FOREIGN KEY (visit_request_id) REFERENCES room_visit_requests (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporter_id INT UNSIGNED NOT NULL,
  target_type ENUM('listing','user','message','review') NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  reason ENUM('fake','fraud','abuse','wrong_info','other') NOT NULL,
  details VARCHAR(1000) NOT NULL DEFAULT '',
  status ENUM('open','investigating','resolved','dismissed') NOT NULL DEFAULT 'open',
  handled_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reports_status (status, id),
  KEY idx_reports_target (target_type, target_id),
  CONSTRAINT fk_reports_reporter_id FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_handled_by FOREIGN KEY (handled_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(500) NOT NULL DEFAULT '',
  link VARCHAR(200) NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_notifications_user (user_id, read_at, id),
  CONSTRAINT fk_notifications_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- document names a file in private storage, never served publicly
CREATE TABLE verification_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  listing_id INT UNSIGNED NULL,
  kind ENUM('college_email','student_id','owner','listing') NOT NULL,
  document VARCHAR(60) NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(500) NULL,
  reviewed_by INT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_verification_status (status, id),
  CONSTRAINT fk_verification_requests_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_verification_requests_listing_id FOREIGN KEY (listing_id) REFERENCES room_listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_verification_requests_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE admin_announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id INT UNSIGNED NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(2000) NOT NULL,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_admin_announcements_admin_id FOREIGN KEY (admin_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE user_blocks (
  blocker_id INT UNSIGNED NOT NULL,
  blocked_id INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT fk_user_blocks_blocker_id FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_blocks_blocked_id FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE faq (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  question VARCHAR(200) NOT NULL,
  answer VARCHAR(1000) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE contact_messages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL,
  message VARCHAR(2000) NOT NULL,
  status ENUM('new','answered') NOT NULL DEFAULT 'new',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_contact_status (status, id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  target_type VARCHAR(40) NULL,
  target_id BIGINT UNSIGNED NULL,
  details JSON NULL,
  ip VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_audit_target (target_type, target_id),
  KEY idx_audit_actor (actor_id, id),
  CONSTRAINT fk_audit_logs_actor_id FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;
