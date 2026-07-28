CREATE DATABASE IF NOT EXISTS tripshare CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tripshare;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  city VARCHAR(80),
  role ENUM('host', 'traveler', 'both') NOT NULL DEFAULT 'traveler',
  gender ENUM('female', 'male', 'prefer_not_to_say') DEFAULT NULL,
  bio TEXT,
  languages JSON DEFAULT NULL,
  interests JSON DEFAULT NULL,
  response_rate TINYINT UNSIGNED DEFAULT NULL,
  response_time VARCHAR(20) DEFAULT NULL,
  rating DECIMAL(3,2) NOT NULL DEFAULT 5.00,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trips (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  host_user_id BIGINT NOT NULL,
  title VARCHAR(180) NOT NULL,
  origin VARCHAR(120) NOT NULL,
  destination VARCHAR(120) NOT NULL,
  departure_date DATE NOT NULL,
  departure_time TIME NOT NULL,
  seats_total INT NOT NULL,
  seats_left INT NOT NULL,
  estimated_split DECIMAL(10,2) NOT NULL,
  vibe VARCHAR(50) NOT NULL,
  travel_mode VARCHAR(50) NOT NULL,
  description TEXT,
  meeting_point VARCHAR(180),
  status ENUM('draft', 'open', 'in_progress', 'closed', 'completed', 'cancelled') NOT NULL DEFAULT 'open',
  gender_preference ENUM('mix', 'women_only', 'men_only') NOT NULL DEFAULT 'mix',
  category VARCHAR(50) DEFAULT NULL,
  rules JSON DEFAULT NULL,
  itinerary JSON DEFAULT NULL,
  tags JSON DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_trips_host FOREIGN KEY (host_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS trip_requests (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  trip_id BIGINT NOT NULL,
  traveler_user_id BIGINT NOT NULL,
  intro TEXT,
  pickup_preference VARCHAR(180),
  status ENUM('pending', 'approved', 'rejected', 'withdrawn') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_requests_trip FOREIGN KEY (trip_id) REFERENCES trips(id),
  CONSTRAINT fk_requests_user FOREIGN KEY (traveler_user_id) REFERENCES users(id),
  UNIQUE KEY uq_trip_user (trip_id, traveler_user_id)
);

CREATE TABLE IF NOT EXISTS trip_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  trip_id BIGINT NOT NULL,
  sender_user_id BIGINT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_trip FOREIGN KEY (trip_id) REFERENCES trips(id),
  CONSTRAINT fk_messages_user FOREIGN KEY (sender_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS trip_members (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  trip_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  member_role ENUM('host', 'traveler') NOT NULL DEFAULT 'traveler',
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_members_trip FOREIGN KEY (trip_id) REFERENCES trips(id),
  CONSTRAINT fk_members_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS trip_expenses (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  trip_id BIGINT NOT NULL,
  expense_type VARCHAR(80) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  notes VARCHAR(255),
  paid_by BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_expenses_trip FOREIGN KEY (trip_id) REFERENCES trips(id),
  CONSTRAINT fk_expenses_payer FOREIGN KEY (paid_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS expense_shares (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  expense_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  share_amount DECIMAL(10,2) NOT NULL,
  status ENUM('self', 'pending', 'pending_confirmation', 'settled', 'disputed') NOT NULL DEFAULT 'pending',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_shares_expense FOREIGN KEY (expense_id) REFERENCES trip_expenses(id) ON DELETE CASCADE,
  CONSTRAINT fk_shares_user FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE KEY uq_expense_user (expense_id, user_id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  trip_id INT NOT NULL,
  reviewer_user_id INT NOT NULL,
  reviewee_user_id INT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review (trip_id, reviewer_user_id, reviewee_user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(48) PRIMARY KEY,
  user_id INT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS fcm_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(512) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_token (user_id, token)
);

CREATE TABLE IF NOT EXISTS saved_trips (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  trip_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_saved (user_id, trip_id)
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_email_verify_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Demo seed data (safe to re-run)
INSERT INTO users (id, full_name, email, password_hash, phone, city, role, gender, bio, rating, is_verified, email_verified)
VALUES
  (1, 'Aarav Sharma',  'aarav@tripshare.app', 'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9876543210', 'Delhi',     'host',     'male',   'Weekend road trip host who likes scenic breakfast stops.', 4.80, 1, 1),
  (2, 'Priya Singh',   'priya@tripshare.app', 'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9988776655', 'Bangalore', 'both',     'female', 'Careful planner with a focus on comfort and safety.', 4.90, 1, 1),
  (3, 'Rohan Patel',   'rohan@tripshare.app', 'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9123456789', 'Pune',      'traveler', 'male',   'Budget traveler who likes shared weekend escapes.', 4.60, 1, 1),
  (4, 'Meera Das',     'meera@tripshare.app', 'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9234567810', 'Delhi',     'traveler', 'female', 'Nature lover and light packer.', 4.70, 1, 1)
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);

INSERT INTO trips (id, host_user_id, title, origin, destination, departure_date, departure_time, seats_total, seats_left, estimated_split, vibe, travel_mode, description, meeting_point, status, gender_preference, category)
VALUES
  (101, 1, 'Delhi to Rishikesh Sunrise Ride',   'Delhi',     'Rishikesh', '2026-09-08', '05:30:00', 4, 2, 1450.00, 'Chill',    'Car', 'Leaving early to avoid traffic with a breakfast stop near Meerut.',             'Akshardham Metro parking',    'open', 'mix', 'adventure'),
  (102, 2, 'Bangalore to Coorg Coffee Trail',   'Bangalore', 'Coorg',     '2026-09-09', '06:00:00', 4, 2, 1250.00, 'Scenic',   'Car', 'Relaxed route with coffee stops and a lunch halt in Kushalnagar.',             'Hebbal flyover service road', 'open', 'mix', 'road_trip'),
  (103, 2, 'Pune to Goa Long Weekend',          'Pune',      'Goa',       '2026-09-14', '19:30:00', 5, 3, 2100.00, 'Flexible', 'SUV', 'Night drive with one dinner halt and a slower South Goa stay.',               'Wakad bridge pickup lane',    'open', 'mix', 'beach')
ON DUPLICATE KEY UPDATE title = VALUES(title);

INSERT INTO trip_requests (id, trip_id, traveler_user_id, intro, pickup_preference, status)
VALUES
  (1001, 101, 4, 'I am flexible on pickup and happy with early starts.', 'Akshardham works for me', 'approved'),
  (1002, 101, 3, 'Looking for a budget weekend and okay sharing fuel and tolls.', 'Can meet near Noida gate', 'pending'),
  (1003, 102, 4, 'Would love a scenic trip and coffee stops.', 'Hebbal is ideal', 'pending')
ON DUPLICATE KEY UPDATE intro = VALUES(intro);

INSERT INTO trip_messages (id, trip_id, sender_user_id, message)
VALUES
  (5001, 101, 1, 'Please keep luggage light so everyone stays comfortable.'),
  (5002, 101, 4, 'Sounds good, I only have one backpack.'),
  (5003, 101, 3, 'Can we stop for breakfast before 8 if possible?')
ON DUPLICATE KEY UPDATE message = VALUES(message);
