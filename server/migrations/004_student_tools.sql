-- Favorite lists, budget, moving checklist, community, reminders.
CREATE TABLE favorite_lists (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(40) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_list_name (user_id, name),
  CONSTRAINT fk_favorite_lists_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
ALTER TABLE saved_rooms
  ADD COLUMN list_id INT UNSIGNED NULL AFTER listing_id,
  ADD CONSTRAINT fk_saved_rooms_list_id FOREIGN KEY (list_id) REFERENCES favorite_lists (id) ON DELETE SET NULL;

CREATE TABLE student_budgets (
  user_id INT UNSIGNED PRIMARY KEY,
  money_in INT UNSIGNED NOT NULL DEFAULT 0,
  rent INT UNSIGNED NOT NULL DEFAULT 0,
  food INT UNSIGNED NOT NULL DEFAULT 0,
  travel INT UNSIGNED NOT NULL DEFAULT 0,
  bills INT UNSIGNED NOT NULL DEFAULT 0,
  study INT UNSIGNED NOT NULL DEFAULT 0,
  other INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_student_budgets_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE checklist_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  body VARCHAR(150) NOT NULL,
  is_done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_checklist_user (user_id, id),
  CONSTRAINT fk_checklist_items_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- A reply has a parent_id. Only top-level posts have a city.
CREATE TABLE community_posts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  author_id INT UNSIGNED NOT NULL,
  parent_id INT UNSIGNED NULL,
  city_id INT UNSIGNED NULL,
  body VARCHAR(1500) NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_posts_parent (parent_id, deleted_at, id),
  CONSTRAINT fk_community_posts_author_id FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_posts_parent_id FOREIGN KEY (parent_id) REFERENCES community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_community_posts_city_id FOREIGN KEY (city_id) REFERENCES cities (id) ON DELETE SET NULL
) ENGINE=InnoDB;
ALTER TABLE reports MODIFY target_type ENUM('listing','user','message','review','post') NOT NULL;

-- When a reminder was sent, so each one goes out once.
ALTER TABLE expense_participants ADD COLUMN reminded_at DATETIME NULL AFTER paid_at;
ALTER TABLE room_listings ADD COLUMN expiry_notice_at DATETIME NULL AFTER expires_at;
