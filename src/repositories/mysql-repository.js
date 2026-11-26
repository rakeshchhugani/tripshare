import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from '../utils/auth.js';
import { parseIstTimestamp } from '../utils/dates.js';
import mysql from 'mysql2/promise';

function normalizeUser(row) {
  if (!row) return null;
  return { ...row, rating: Number(row.rating), verified: Boolean(row.verified), emailVerified: Boolean(row.emailVerified), phoneVerified: Boolean(row.phoneVerified) };
}

export function createMysqlRepository(config) {
  const pool = mysql.createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true
  });

  // The app is IST-only, but the DB server's own clock/session timezone may be UTC (e.g. a
  // default Linux VPS). Timestamps are returned as naive strings (dateStrings: true) and the
  // client parses them as local time, so NOW()/CURRENT_TIMESTAMP must actually produce IST —
  // otherwise every created_at (notifications, messages, reviews, ...) displays ~5:30 fast.
  pool.on('connection', (connection) => {
    connection.query("SET time_zone = '+05:30'");
  });

  pool.query(`CREATE TABLE IF NOT EXISTS reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trip_id INT NOT NULL,
    reviewer_user_id INT NOT NULL,
    reviewee_user_id INT NOT NULL,
    rating TINYINT NOT NULL,
    comment TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_review (trip_id, reviewer_user_id, reviewee_user_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS contact_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS fcm_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token VARCHAR(512) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_token (user_id, token)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS saved_trips (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    trip_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_saved (user_id, trip_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body VARCHAR(500) NULL,
    trip_id INT NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_read (user_id, read_at),
    INDEX idx_user_created (user_id, created_at)
  )`).catch(console.error);

  pool.query(`ALTER TABLE trips ADD COLUMN end_date DATE NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN trip_type VARCHAR(20) NOT NULL DEFAULT 'day_trip'`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN tags JSON DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN languages JSON DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN interests JSON DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN vehicle_info VARCHAR(255) DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN deleted_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN response_rate TINYINT UNSIGNED DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN response_time VARCHAR(20) DEFAULT NULL`).catch(() => {});
  // 'awaiting_payment' / 'expired' are the booking-fee states (approved but unpaid / hold lapsed).
  pool.query(`ALTER TABLE trip_requests MODIFY COLUMN status ENUM('pending','approved','rejected','withdrawn','removed','awaiting_payment','expired') NOT NULL DEFAULT 'pending'`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN phone_verified TINYINT(1) NOT NULL DEFAULT 0`).catch(() => {});
  // Google sign-in: accounts created via Google have no password until they use "forgot password".
  pool.query(`ALTER TABLE users ADD COLUMN google_sub VARCHAR(64) NULL UNIQUE`).catch(() => {});
  pool.query(`ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL`).catch(() => {});
  // Booking fee: an approved-but-unpaid request holds its seat until payment_due_at.
  pool.query(`ALTER TABLE trip_requests ADD COLUMN payment_due_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trip_requests ADD COLUMN payment_reminder_sent_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`CREATE TABLE IF NOT EXISTS booking_fees (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    trip_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    amount INT NOT NULL,
    status ENUM('created','paid','refunded','failed') NOT NULL DEFAULT 'created',
    provider VARCHAR(20) NOT NULL,
    provider_order_id VARCHAR(100) NULL,
    provider_payment_id VARCHAR(100) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    paid_at TIMESTAMP NULL,
    INDEX idx_trip_user (trip_id, user_id)
  )`).catch((err) => console.error('[db] booking_fees table:', err.message));
  pool.query(`ALTER TABLE trips ADD COLUMN reminder_24h_sent_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN reminder_short_sent_at TIMESTAMP NULL`).catch(() => {});

  pool.query(`CREATE TABLE IF NOT EXISTS phone_verification_sessions (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    phone VARCHAR(20) NOT NULL,
    session_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_pvs_user (user_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS user_blocks (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    blocker_user_id INT NOT NULL,
    blocked_user_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_block (blocker_user_id, blocked_user_id),
    INDEX idx_blocker (blocker_user_id),
    INDEX idx_blocked (blocked_user_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS reports (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    reporter_user_id INT NOT NULL,
    reported_user_id INT NULL,
    trip_id INT NULL,
    conversation_id INT NULL,
    reason VARCHAR(30) NOT NULL,
    details VARCHAR(1000) NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'normal',
    status VARCHAR(20) NOT NULL DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMP NULL,
    INDEX idx_reported (reported_user_id),
    INDEX idx_status (status)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS sos_events (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    trip_id INT NOT NULL,
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sos_trip (trip_id),
    INDEX idx_sos_user (user_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS conversations (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_one_id BIGINT NOT NULL,
    user_two_id BIGINT NOT NULL,
    trip_id BIGINT NULL,
    last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_conversation_pair (user_one_id, user_two_id),
    INDEX idx_conv_user_two (user_two_id)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS direct_messages (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    conversation_id BIGINT NOT NULL,
    sender_user_id BIGINT NOT NULL,
    message TEXT NOT NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dm_conversation (conversation_id, created_at)
  )`).catch(console.error);

  pool.query(`ALTER TABLE notifications ADD COLUMN conversation_id BIGINT NULL`).catch(() => {});

  pool.query(`ALTER TABLE trips ADD COLUMN custom_image_url VARCHAR(500) DEFAULT NULL`).catch(() => {});

  pool.query(`CREATE TABLE IF NOT EXISTS image_reviews (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    type VARCHAR(20) NOT NULL,
    target_id INT NOT NULL,
    submitted_by_user_id INT NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    rejection_reason VARCHAR(255) NULL,
    reviewed_by_user_id INT NULL,
    reviewed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ir_status (status),
    INDEX idx_ir_target (type, target_id)
  )`).catch(console.error);

  // Trip lifecycle automation: outcome/verification tracking (Awaiting Host, Host No-show, etc.)
  pool.query(`ALTER TABLE trips ADD COLUMN outcome VARCHAR(20) NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN verification_state VARCHAR(20) NOT NULL DEFAULT 'not_required'`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN verification_prompt_sent_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN auto_completed_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN completion_prompt_sent_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN outcome_set_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN no_show_reason VARCHAR(30) NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN no_show_reason_details VARCHAR(500) NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN no_show_reason_submitted_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN postponed_at TIMESTAMP NULL`).catch(() => {});
  pool.query(`ALTER TABLE trips ADD COLUMN route_points JSON DEFAULT NULL`).catch(() => {});

  pool.query(`CREATE TABLE IF NOT EXISTS trip_arrival_confirmations (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    trip_id INT NOT NULL,
    user_id INT NOT NULL,
    response VARCHAR(20) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_confirmation (trip_id, user_id),
    INDEX idx_tac_trip (trip_id)
  )`).catch(console.error);

  // Live trip tracking (GPS sharing during a trip)
  pool.query(`CREATE TABLE IF NOT EXISTS tracking_sessions (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    trip_id BIGINT NOT NULL,
    host_user_id BIGINT NOT NULL,
    status ENUM('active','paused','completed','cancelled') NOT NULL DEFAULT 'active',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP NULL,
    pause_reason VARCHAR(120) NULL,
    pause_started_at TIMESTAMP NULL,
    pause_expected_minutes SMALLINT NULL,
    last_deviation_alert_at TIMESTAMP NULL,
    INDEX idx_trip_status (trip_id, status)
  )`).catch(console.error);

  pool.query(`CREATE TABLE IF NOT EXISTS location_pings (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    tracking_session_id BIGINT NOT NULL,
    trip_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    role ENUM('host','traveler') NOT NULL,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    speed_kmh DECIMAL(6,2) NULL,
    heading SMALLINT NULL,
    accuracy_m SMALLINT NULL,
    recorded_at TIMESTAMP NOT NULL,
    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_session_user_time (tracking_session_id, user_id, recorded_at),
    INDEX idx_trip_time (trip_id, recorded_at)
  )`).catch(console.error);

  pool.query(`ALTER TABLE users ADD COLUMN emergency_contact_name VARCHAR(120) DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN emergency_contact_phone VARCHAR(30) DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE users ADD COLUMN emergency_contact_email VARCHAR(180) DEFAULT NULL`).catch(() => {});

  pool.query(`ALTER TABLE sos_events ADD COLUMN vehicle_info VARCHAR(255) DEFAULT NULL`).catch(() => {});
  pool.query(`ALTER TABLE sos_events ADD COLUMN tracking_session_id BIGINT NULL`).catch(() => {});
  pool.query(`ALTER TABLE sos_events ADD COLUMN resolved_at TIMESTAMP NULL`).catch(() => {});

  // Seed sample reviews for the landing page if the table is empty
  pool.query(`
    INSERT IGNORE INTO reviews (trip_id, reviewer_user_id, reviewee_user_id, rating, comment)
    SELECT seed.trip_id, seed.reviewer_id, seed.host_id, seed.rating, seed.comment
    FROM (
      SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 0)                                      AS trip_id,
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 0) ORDER BY u.id LIMIT 1 OFFSET 0) AS reviewer_id,
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 0)                                  AS host_id,
        5 AS rating,
        'Met my best travel buddies on CoRoute. Transparent costs, great vibe check, and the host was super responsive.' AS comment
      UNION ALL SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 0),
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 0) ORDER BY u.id LIMIT 1 OFFSET 1),
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 0),
        5,
        'As a solo female traveler I was skeptical, but the verified profiles gave me confidence. Ladakh with 4 strangers who felt like friends by day 2.'
      UNION ALL SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 1),
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 1) ORDER BY u.id LIMIT 1 OFFSET 0),
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 1),
        5,
        'Hosted my first trip through CoRoute. The approval flow was smooth, chat kept everyone in sync, and splitting costs was completely hassle-free.'
      UNION ALL SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 1),
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 1) ORDER BY u.id LIMIT 1 OFFSET 1),
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 1),
        4,
        'Saved almost ₹4,000 by sharing transport. The cost breakdown was completely transparent — no surprise bills at the end.'
      UNION ALL SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 2),
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 2) ORDER BY u.id LIMIT 1 OFFSET 0),
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 2),
        5,
        'Loved the vibe filter! Found a group that matched my travel style perfectly. Spiti Valley did not disappoint.'
      UNION ALL SELECT
        (SELECT t.id FROM trips t ORDER BY t.id LIMIT 1 OFFSET 2),
        (SELECT u.id FROM users u WHERE u.id != (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 2) ORDER BY u.id LIMIT 1 OFFSET 1),
        (SELECT host_user_id FROM trips ORDER BY id LIMIT 1 OFFSET 2),
        5,
        'The group chat before departure really helped us coordinate. Met some genuinely great people and came back with memories worth keeping.'
    ) seed
    WHERE seed.trip_id IS NOT NULL
      AND seed.reviewer_id IS NOT NULL
      AND seed.host_id IS NOT NULL
      AND seed.reviewer_id != seed.host_id
      AND NOT EXISTS (SELECT 1 FROM reviews LIMIT 1)
  `).catch(console.error);

  return {
    async getLandingStats() {
      const [[stats]] = await pool.query(
        `SELECT
          (SELECT COUNT(*) FROM trips WHERE status = 'open')        AS openTrips,
          (SELECT COUNT(DISTINCT host_user_id) FROM trips)          AS activeHosts,
          (SELECT COUNT(*) FROM users WHERE is_verified = 1)        AS verifiedTravelers,
          (SELECT COUNT(*) FROM trips WHERE status != 'draft')      AS totalTrips,
          (SELECT COUNT(*) FROM users)                              AS totalUsers,
          (SELECT ROUND(AVG(rating), 1) FROM reviews)               AS avgRating,
          (SELECT COUNT(*) FROM reviews)                            AS totalReviews`
      );
      return stats;
    },

    async getPopularDestinations(limit = 6) {
      const [rows] = await pool.query(
        `SELECT destination, COUNT(*) AS tripCount
         FROM trips
         WHERE status = 'open'
         GROUP BY destination
         ORDER BY tripCount DESC
         LIMIT ?`,
        [limit]
      );
      return rows.map(r => ({ name: r.destination, trips: Number(r.tripCount) }));
    },

    async getCategories() {
      return {
        travelModes: ['Car', 'SUV', 'Bike convoy', 'Train meet-up'],
        vibes: ['Chill', 'Scenic', 'Adventure', 'Flexible', 'Fast'],
        preferences: ['No smoking', 'Women-friendly', 'Budget', 'Music', 'Backpackers']
      };
    },

    async getTrips() {
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.title,
          t.origin,
          t.destination,
          t.departure_date AS departureDate,
          t.departure_time AS departureTime,
          t.end_date AS endDate,
          t.trip_type AS tripType,
          t.seats_total AS seatsTotal,
          t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit,
          t.vibe,
          t.travel_mode AS travelMode,
          t.status,
          t.outcome,
          t.verification_state AS verificationState,
          t.gender_preference AS genderPreference,
          t.category,
          t.description,
          t.meeting_point AS meetingPoint,
          t.custom_image_url AS customImageUrl,
          t.updated_at AS updatedAt,
          u.id AS hostId,
          u.full_name AS hostName,
          u.rating AS hostRating,
          u.is_verified AS hostVerified,
          u.avatar_url AS hostAvatarUrl
        FROM trips t
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE t.status != 'draft'
        ORDER BY t.departure_date, t.departure_time`
      );

      const trips = rows.map((row) => ({
        ...row,
        host: {
          id: row.hostId,
          name: row.hostName,
          rating: Number(row.hostRating),
          verified: Boolean(row.hostVerified),
          avatarUrl: row.hostAvatarUrl || null
        }
      }));

      // Only 'approved' — getTripRequests() also returns pending requests with private intro/
      // pickup-preference text, which must never leak on this public listing.
      if (trips.length > 0) {
        const [approvedRows] = await pool.query(
          `SELECT tr.trip_id AS tripId, tr.traveler_user_id AS travelerId,
                  u.full_name AS travelerName, u.avatar_url AS travelerAvatarUrl, tr.status
           FROM trip_requests tr INNER JOIN users u ON u.id = tr.traveler_user_id
           WHERE tr.trip_id IN (?) AND tr.status = 'approved'`,
          [trips.map((t) => t.id)]
        );
        const byTripId = new Map();
        for (const r of approvedRows) {
          if (!byTripId.has(r.tripId)) byTripId.set(r.tripId, []);
          byTripId.get(r.tripId).push(r);
        }
        for (const trip of trips) trip.requests = byTripId.get(trip.id) || [];
      }

      return trips;
    },

    async getUserRequestStatusMap(userId) {
      const [rows] = await pool.query(
        `SELECT trip_id AS tripId, status FROM trip_requests WHERE traveler_user_id = ?`,
        [userId]
      );
      const map = {};
      for (const row of rows) map[row.tripId] = row.status;
      return map;
    },

    async getFeaturedTrips() {
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.title,
          t.origin,
          t.destination,
          t.departure_date AS departureDate,
          t.departure_time AS departureTime,
          t.end_date AS endDate,
          t.trip_type AS tripType,
          t.seats_total AS seatsTotal,
          t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit,
          t.vibe,
          t.travel_mode AS travelMode,
          t.status,
          t.gender_preference AS genderPreference,
          t.category,
          t.description,
          t.meeting_point AS meetingPoint,
          t.custom_image_url AS customImageUrl,
          u.id AS hostId,
          u.full_name AS hostName,
          u.rating AS hostRating,
          u.is_verified AS hostVerified,
          u.avatar_url AS hostAvatarUrl,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS hostReviewCount
        FROM trips t
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE t.status = 'open'
        ORDER BY (SELECT COUNT(*) FROM trip_requests WHERE trip_id = t.id AND status = 'approved') DESC, t.departure_date ASC
        LIMIT 6`
      );
      return rows.map((row) => ({
        ...row,
        host: {
          id: row.hostId,
          name: row.hostName,
          rating: Number(row.hostRating),
          verified: Boolean(row.hostVerified),
          avatarUrl: row.hostAvatarUrl || null,
          reviewCount: Number(row.hostReviewCount)
        }
      }));
    },

    async getWomenOnlyTrips(limit = 6) {
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.title,
          t.origin,
          t.destination,
          t.departure_date AS departureDate,
          t.departure_time AS departureTime,
          t.end_date AS endDate,
          t.trip_type AS tripType,
          t.seats_total AS seatsTotal,
          t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit,
          t.vibe,
          t.travel_mode AS travelMode,
          t.status,
          t.gender_preference AS genderPreference,
          t.category,
          t.description,
          t.meeting_point AS meetingPoint,
          t.custom_image_url AS customImageUrl,
          u.id AS hostId,
          u.full_name AS hostName,
          u.rating AS hostRating,
          u.is_verified AS hostVerified,
          u.avatar_url AS hostAvatarUrl,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS hostReviewCount
        FROM trips t
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE t.status = 'open' AND t.gender_preference = 'women_only'
        ORDER BY (SELECT COUNT(*) FROM trip_requests WHERE trip_id = t.id AND status = 'approved') DESC, t.departure_date ASC
        LIMIT ?`,
        [limit]
      );
      return rows.map((row) => ({
        ...row,
        host: {
          id: row.hostId,
          name: row.hostName,
          rating: Number(row.hostRating),
          verified: Boolean(row.hostVerified),
          avatarUrl: row.hostAvatarUrl || null,
          reviewCount: Number(row.hostReviewCount)
        }
      }));
    },

    async getTripById(id) {
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.host_user_id AS hostId,
          t.title,
          t.origin,
          t.destination,
          t.departure_date AS departureDate,
          t.departure_time AS departureTime,
          t.end_date AS endDate,
          t.trip_type AS tripType,
          t.seats_total AS seatsTotal,
          t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit,
          t.vibe,
          t.travel_mode AS travelMode,
          t.status,
          t.gender_preference AS genderPreference,
          t.category,
          t.description,
          t.meeting_point AS meetingPoint,
          t.rules,
          t.itinerary,
          t.tags,
          t.route_points AS routePoints,
          t.custom_image_url AS customImageUrl,
          t.outcome,
          t.verification_state AS verificationState,
          t.verification_prompt_sent_at AS verificationPromptSentAt,
          t.auto_completed_at AS autoCompletedAt,
          t.completion_prompt_sent_at AS completionPromptSentAt,
          t.outcome_set_at AS outcomeSetAt,
          t.no_show_reason AS noShowReason,
          t.no_show_reason_details AS noShowReasonDetails,
          t.no_show_reason_submitted_at AS noShowReasonSubmittedAt,
          t.postponed_at AS postponedAt,
          u.full_name AS hostName,
          u.rating AS hostRating,
          u.is_verified AS hostVerified,
          u.avatar_url AS hostAvatarUrl,
          u.city AS hostCity,
          u.gender AS hostGender,
          u.role AS hostRole,
          u.bio AS hostBio,
          u.languages AS hostLanguages,
          u.interests AS hostInterests,
          u.vehicle_info AS hostVehicleInfo,
          u.response_rate AS hostResponseRate,
          u.response_time AS hostResponseTime,
          u.created_at AS hostMemberSince,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS hostReviewCount,
          (SELECT COUNT(*) FROM trips WHERE host_user_id = u.id AND status = 'completed') AS hostTripsCompleted
        FROM trips t
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE t.id = ?
        LIMIT 1`,
        [id]
      );
      if (!rows[0]) return null;
      const row = rows[0];
      const trip = {
        ...row,
        rules: typeof row.rules === 'string' ? JSON.parse(row.rules) : (row.rules || []),
        itinerary: typeof row.itinerary === 'string' ? JSON.parse(row.itinerary) : (row.itinerary || []),
        tags: typeof row.tags === 'string' ? JSON.parse(row.tags) : (row.tags || []),
        routePoints: typeof row.routePoints === 'string' ? JSON.parse(row.routePoints) : (row.routePoints || null),
        host: {
          id: row.hostId,
          name: row.hostName,
          rating: Number(row.hostRating),
          verified: Boolean(row.hostVerified),
          avatarUrl: row.hostAvatarUrl || null,
          reviewCount: Number(row.hostReviewCount),
          city: row.hostCity || null,
          gender: row.hostGender || null,
          role: row.hostRole || null,
          bio: row.hostBio || null,
          tripsCompleted: Number(row.hostTripsCompleted),
          languages: typeof row.hostLanguages === 'string' ? JSON.parse(row.hostLanguages) : (row.hostLanguages || null),
          interests: typeof row.hostInterests === 'string' ? JSON.parse(row.hostInterests) : (row.hostInterests || null),
          vehicleInfo: row.hostVehicleInfo || null,
          responseRate: row.hostResponseRate != null ? Number(row.hostResponseRate) : null,
          responseTime: row.hostResponseTime || null,
          memberSince: row.hostMemberSince ? (row.hostMemberSince instanceof Date ? row.hostMemberSince : new Date(row.hostMemberSince)).toISOString().slice(0, 10) : null
        }
      };
      [trip.requests, trip.messages] = await Promise.all([
        this.getTripRequests(id),
        this.getTripMessages(id)
      ]);
      return trip;
    },

    async updateTripRoutePoints(id, routePoints) {
      await pool.query(`UPDATE trips SET route_points = ? WHERE id = ?`, [JSON.stringify(routePoints), id]);
    },

    async createTrip(payload) {
      const [result] = await pool.query(
        `INSERT INTO trips
          (host_user_id, title, origin, destination, departure_date, departure_time, end_date, trip_type, seats_total, seats_left, estimated_split, vibe, travel_mode, description, meeting_point, gender_preference, category, rules, itinerary, tags, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payload.hostUserId,
          payload.title || `${payload.origin} to ${payload.destination} Shared Trip`,
          payload.origin,
          payload.destination,
          payload.departureDate,
          payload.departureTime,
          payload.endDate || null,
          payload.tripType || 'day_trip',
          payload.seatsTotal,
          payload.seatsTotal,
          payload.estimatedSplit,
          payload.vibe,
          payload.travelMode,
          payload.description,
          payload.meetingPoint,
          payload.genderPreference || 'mix',
          payload.category || null,
          JSON.stringify(payload.rules || []),
          JSON.stringify(payload.itinerary || []),
          JSON.stringify(payload.tags || []),
          payload.status === 'draft' ? 'draft' : 'open'
        ]
      );
      return this.getTripById(result.insertId);
    },

    async getHostDashboard(hostId) {
      const [hostRows] = await pool.query(
        `SELECT t.id, t.title, t.origin, t.destination, t.departure_date AS departureDate, t.departure_time AS departureTime,
          t.end_date AS endDate, t.trip_type AS tripType, t.seats_total AS seatsTotal, t.seats_left AS seatsLeft, t.estimated_split AS estimatedSplit,
          t.vibe, t.travel_mode AS travelMode, t.status, t.gender_preference AS genderPreference,
          t.category, t.description, t.meeting_point AS meetingPoint, t.custom_image_url AS customImageUrl,
          t.verification_state AS verificationState, t.outcome,
          u.id AS hostId, u.full_name AS hostName, u.rating AS hostRating, u.is_verified AS hostVerified, u.avatar_url AS hostAvatarUrl
        FROM trips t INNER JOIN users u ON u.id = t.host_user_id
        WHERE t.host_user_id = ? ORDER BY t.departure_date, t.departure_time`,
        [hostId]
      );
      const trips = hostRows.map((row) => ({ ...row, host: { id: row.hostId, name: row.hostName, rating: Number(row.hostRating), verified: Boolean(row.hostVerified), avatarUrl: row.hostAvatarUrl || null } }));
      const [users] = await pool.query(`SELECT id, full_name AS name, email, city, gender, rating, is_verified AS verified, avatar_url AS avatarUrl FROM users WHERE id = ?`, [hostId]);
      const allRequests = await Promise.all(trips.map((trip) => this.getTripRequests(trip.id)));
      const tripsWithRequests = trips.map((trip, i) => ({ ...trip, requests: allRequests[i] }));
      return {
        host: users[0] || null,
        stats: {
          tripsHosted: trips.filter(t => t.status !== 'draft').length,
          pendingRequests: allRequests.flat().filter((r) => r.status === 'pending').length,
          seatsLeft: trips.reduce((total, trip) => total + Number(trip.seatsLeft), 0)
        },
        trips: tripsWithRequests
      };
    },

    async getTripRequests(tripId) {
      const [rows] = await pool.query(
        `SELECT
          tr.id,
          tr.trip_id AS tripId,
          tr.traveler_user_id AS travelerId,
          u.full_name AS travelerName,
          u.avatar_url AS travelerAvatarUrl,
          u.rating AS travelerRating,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS travelerReviewCount,
          tr.intro,
          tr.pickup_preference AS pickupPreference,
          tr.status,
          tr.payment_due_at AS paymentDueAt,
          tr.created_at AS createdAt
        FROM trip_requests tr
        INNER JOIN users u ON u.id = tr.traveler_user_id
        WHERE tr.trip_id = ?
        ORDER BY tr.created_at DESC`,
        [tripId]
      );
      return rows.map((row) => ({
        ...row,
        paymentDueAt: row.paymentDueAt ? parseIstTimestamp(row.paymentDueAt).toISOString() : null,
        travelerRating: row.travelerRating != null ? Number(row.travelerRating) : null,
        travelerReviewCount: Number(row.travelerReviewCount)
      }));
    },

    async createJoinRequest(tripId, payload) {
      const travelerId = payload.travelerId;
      const [[existing]] = await pool.query(
        `SELECT id FROM trip_requests WHERE trip_id = ? AND traveler_user_id = ? AND status IN ('withdrawn', 'expired') LIMIT 1`,
        [tripId, travelerId]
      );
      let requestId;
      if (existing) {
        await pool.query(
          `UPDATE trip_requests SET status = 'pending', intro = ?, pickup_preference = ?, updated_at = NOW() WHERE id = ?`,
          [payload.intro, payload.pickupPreference, existing.id]
        );
        requestId = existing.id;
      } else {
        const [result] = await pool.query(
          `INSERT INTO trip_requests (trip_id, traveler_user_id, intro, pickup_preference, status)
           VALUES (?, ?, ?, ?, 'pending')`,
          [tripId, travelerId, payload.intro, payload.pickupPreference]
        );
        requestId = result.insertId;
      }
      const [rows] = await pool.query(
        `SELECT tr.id, tr.trip_id AS tripId, tr.traveler_user_id AS travelerId,
                u.full_name AS travelerName, tr.intro, tr.pickup_preference AS pickupPreference,
                tr.status, tr.created_at AS createdAt
         FROM trip_requests tr INNER JOIN users u ON u.id = tr.traveler_user_id
         WHERE tr.id = ? LIMIT 1`,
        [requestId]
      );
      return rows[0] || null;
    },

    async getRequestById(requestId) {
      const [[row]] = await pool.query(
        `SELECT tr.id, tr.trip_id AS tripId, tr.traveler_user_id AS travelerUserId,
          tr.status, t.departure_date AS departureDate, t.host_user_id AS hostUserId,
          t.title AS tripTitle, t.origin, t.destination,
          traveler.full_name AS travelerName, traveler.email AS travelerEmail,
          host.full_name AS hostName, host.email AS hostEmail
         FROM trip_requests tr
         INNER JOIN trips t ON t.id = tr.trip_id
         INNER JOIN users traveler ON traveler.id = tr.traveler_user_id
         INNER JOIN users host ON host.id = t.host_user_id
         WHERE tr.id = ? LIMIT 1`,
        [requestId]
      );
      return row || null;
    },

    async getTripCancelContacts(tripId) {
      const [rows] = await pool.query(
        `SELECT u.email, u.full_name AS name, t.title, t.origin, t.destination,
          t.departure_date AS departureDate
         FROM trip_requests tr
         INNER JOIN users u ON u.id = tr.traveler_user_id
         INNER JOIN trips t ON t.id = tr.trip_id
         WHERE tr.trip_id = ? AND tr.status = 'approved'`,
        [tripId]
      );
      return rows;
    },

    async getTripHostContact(tripId) {
      const [[row]] = await pool.query(
        `SELECT u.id AS hostUserId, u.email AS hostEmail, u.full_name AS hostName, t.title AS tripTitle
         FROM trips t INNER JOIN users u ON u.id = t.host_user_id
         WHERE t.id = ? LIMIT 1`,
        [tripId]
      );
      return row || null;
    },

    async saveFcmToken(userId, token) {
      await pool.query(
        `INSERT INTO fcm_tokens (user_id, token) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE updated_at = NOW()`,
        [userId, token]
      );
    },

    async getFcmTokensForUsers(userIds) {
      if (!userIds?.length) return [];
      const [rows] = await pool.query(
        `SELECT token FROM fcm_tokens WHERE user_id IN (?)`,
        [userIds]
      );
      return rows.map((r) => r.token);
    },

    async deleteFcmTokens(tokens) {
      if (!tokens?.length) return;
      await pool.query(`DELETE FROM fcm_tokens WHERE token IN (?)`, [tokens]);
    },

    async getTripParticipantUserIds(tripId) {
      const [[hostRow]] = await pool.query(
        'SELECT host_user_id FROM trips WHERE id = ? LIMIT 1',
        [tripId]
      );
      if (!hostRow) return [];
      const [travelerRows] = await pool.query(
        'SELECT traveler_user_id FROM trip_requests WHERE trip_id = ? AND status = "approved"',
        [tripId]
      );
      return [hostRow.host_user_id, ...travelerRows.map((r) => r.traveler_user_id)];
    },

    async getTripParticipantContacts(tripId) {
      const [rows] = await pool.query(
        `SELECT u.id, u.email, u.full_name AS name
         FROM trips t
         INNER JOIN users u ON u.id = t.host_user_id
         WHERE t.id = ?
         UNION
         SELECT u.id, u.email, u.full_name AS name
         FROM trip_requests tr
         INNER JOIN users u ON u.id = tr.traveler_user_id
         WHERE tr.trip_id = ? AND tr.status = 'approved'`,
        [tripId, tripId]
      );
      return rows;
    },

    // Phone numbers for the "Call" button — every other participant on the trip
    // (host + approved travelers), excluding whoever is asking. Never returned
    // outside a trip-participant-gated route (see isTripParticipant in api.js).
    async getTripCallContacts(tripId, excludeUserId) {
      const [rows] = await pool.query(
        `SELECT u.id, u.full_name AS name, u.phone, u.avatar_url AS avatarUrl, 1 AS isHost
         FROM trips t
         INNER JOIN users u ON u.id = t.host_user_id
         WHERE t.id = ? AND u.id != ?
         UNION
         SELECT u.id, u.full_name AS name, u.phone, u.avatar_url AS avatarUrl, 0 AS isHost
         FROM trip_requests tr
         INNER JOIN users u ON u.id = tr.traveler_user_id
         WHERE tr.trip_id = ? AND tr.status = 'approved' AND u.id != ?`,
        [tripId, excludeUserId, tripId, excludeUserId]
      );
      return rows.filter(r => r.phone).map(r => ({ ...r, isHost: Boolean(r.isHost) }));
    },

    async getTripsNeeding24hReminder() {
      const [rows] = await pool.query(
        `SELECT id, title, origin, destination, departure_date AS departureDate,
          departure_time AS departureTime, meeting_point AS meetingPoint
         FROM trips
         WHERE status IN ('open', 'in_progress')
           AND reminder_24h_sent_at IS NULL
           AND TIMESTAMP(departure_date, departure_time) BETWEEN NOW() + INTERVAL 23 HOUR AND NOW() + INTERVAL 25 HOUR`
      );
      return rows;
    },

    async getTripsNeedingShortReminder() {
      const [rows] = await pool.query(
        `SELECT id, title, origin, destination, departure_date AS departureDate,
          departure_time AS departureTime, meeting_point AS meetingPoint
         FROM trips
         WHERE status IN ('open', 'in_progress')
           AND reminder_short_sent_at IS NULL
           AND TIMESTAMP(departure_date, departure_time) BETWEEN NOW() + INTERVAL 2 HOUR AND NOW() + INTERVAL 3 HOUR`
      );
      return rows;
    },

    async markReminderSent(tripId, kind) {
      const column = kind === 'short' ? 'reminder_short_sent_at' : 'reminder_24h_sent_at';
      await pool.query(`UPDATE trips SET ${column} = NOW() WHERE id = ?`, [tripId]);
    },

    // ── Trip lifecycle automation (Awaiting Host / Host No-show verification / auto-complete) ──

    async getTripsPastGraceAwaitingAction() {
      const [rows] = await pool.query(
        `SELECT t.id, t.title, t.host_user_id AS hostUserId,
          (SELECT COUNT(*) FROM trip_requests WHERE trip_id = t.id AND status = 'approved') AS approvedCount
         FROM trips t
         WHERE t.status = 'open'
           AND t.verification_state = 'not_required'
           AND t.outcome IS NULL
           AND TIMESTAMP(t.departure_date, t.departure_time) <= NOW() - INTERVAL 60 MINUTE`
      );
      return rows;
    },

    async expireTripNoParticipants(tripId) {
      await pool.query(
        `UPDATE trips SET status = 'completed', outcome = 'expired', outcome_set_at = NOW(), auto_completed_at = NOW()
         WHERE id = ? AND status = 'open'`,
        [tripId]
      );
    },

    async kickoffVerification(tripId) {
      await pool.query(
        `UPDATE trips SET status = 'completed', verification_state = 'waiting', verification_prompt_sent_at = NOW()
         WHERE id = ? AND status = 'open'`,
        [tripId]
      );
    },

    async getTripsNeedingVerificationRecompute() {
      const [rows] = await pool.query(
        `SELECT id FROM trips WHERE verification_state = 'waiting'`
      );
      return rows.map((r) => r.id);
    },

    async getVerificationContext(tripId) {
      const [[row]] = await pool.query(
        `SELECT t.status, t.outcome, t.verification_state AS verificationState,
          t.verification_prompt_sent_at AS verificationPromptSentAt,
          (SELECT COUNT(*) FROM trip_requests WHERE trip_id = t.id AND status = 'approved') AS approvedCount
         FROM trips t WHERE t.id = ? LIMIT 1`,
        [tripId]
      );
      return row || null;
    },

    async submitArrivalConfirmation(tripId, userId, response) {
      await pool.query(
        `INSERT INTO trip_arrival_confirmations (trip_id, user_id, response) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE response = VALUES(response), updated_at = NOW()`,
        [tripId, userId, response]
      );
    },

    async getArrivalConfirmations(tripId) {
      const [rows] = await pool.query(
        `SELECT user_id AS userId, response FROM trip_arrival_confirmations WHERE trip_id = ?`,
        [tripId]
      );
      return rows;
    },

    async markVerificationVerdict(tripId, outcome, status = 'completed') {
      await pool.query(
        `UPDATE trips SET status = ?, outcome = ?, outcome_set_at = NOW(), verification_state = 'completed' WHERE id = ?`,
        [status, outcome, tripId]
      );
    },

    async clearVerification(tripId) {
      await pool.query(
        `UPDATE trips SET verification_state = 'not_required', verification_prompt_sent_at = NULL WHERE id = ?`,
        [tripId]
      );
    },

    async setOutcome(tripId, outcome) {
      await pool.query(`UPDATE trips SET outcome = ?, outcome_set_at = NOW() WHERE id = ?`, [outcome, tripId]);
    },

    async submitNoShowReason(tripId, hostUserId, reason, details) {
      const [[trip]] = await pool.query(
        `SELECT outcome, outcome_set_at AS outcomeSetAt FROM trips WHERE id = ? AND host_user_id = ? LIMIT 1`,
        [tripId, hostUserId]
      );
      if (!trip || trip.outcome !== 'host_no_show') return null;
      await pool.query(
        `UPDATE trips SET no_show_reason = ?, no_show_reason_details = ?, no_show_reason_submitted_at = NOW()
         WHERE id = ? AND host_user_id = ?`,
        [reason, details || null, tripId, hostUserId]
      );
      const withinDisputeWindow = new Date() <= new Date(parseIstTimestamp(trip.outcomeSetAt).getTime() + 7 * 24 * 60 * 60 * 1000);
      if (withinDisputeWindow) {
        await this.markVerificationVerdict(tripId, 'under_review');
        return { disputed: true };
      }
      return { disputed: false };
    },

    async getTripsForCompletionPrompt() {
      const [rows] = await pool.query(
        `SELECT id, host_user_id AS hostUserId, title FROM trips
         WHERE status = 'in_progress' AND completion_prompt_sent_at IS NULL
           AND NOW() >= TIMESTAMP(COALESCE(end_date, departure_date), '23:59:59')`
      );
      return rows;
    },

    async markCompletionPromptSent(tripId) {
      await pool.query(`UPDATE trips SET completion_prompt_sent_at = NOW() WHERE id = ?`, [tripId]);
    },

    async getTripsForAutoComplete() {
      const [rows] = await pool.query(
        `SELECT id, host_user_id AS hostUserId, title FROM trips
         WHERE status = 'in_progress' AND completion_prompt_sent_at IS NOT NULL
           AND NOW() >= completion_prompt_sent_at + INTERVAL 24 HOUR`
      );
      return rows;
    },

    async autoCompleteTrip(tripId) {
      await pool.query(
        `UPDATE trips SET status = 'completed', outcome = 'successful', outcome_set_at = NOW(), auto_completed_at = NOW()
         WHERE id = ? AND status = 'in_progress'`,
        [tripId]
      );
    },

    async getHostReliability(hostUserId) {
      const [[row]] = await pool.query(
        `SELECT
          COUNT(CASE WHEN outcome = 'successful' THEN 1 END) AS successfulCount,
          COUNT(CASE WHEN outcome = 'host_no_show' THEN 1 END) AS verifiedNoShows,
          COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelledCount
         FROM trips WHERE host_user_id = ?`,
        [hostUserId]
      );
      const successful = Number(row.successfulCount);
      const noShows = Number(row.verifiedNoShows);
      const denom = successful + noShows;
      return {
        completedTrips: successful,
        cancelledTrips: Number(row.cancelledCount),
        verifiedNoShows: noShows,
        reliabilityScore: denom > 0 ? Math.round((successful / denom) * 100) : null
      };
    },

    async blockUser(blockerUserId, blockedUserId) {
      await pool.query(
        'INSERT IGNORE INTO user_blocks (blocker_user_id, blocked_user_id) VALUES (?, ?)',
        [blockerUserId, blockedUserId]
      );
    },

    async unblockUser(blockerUserId, blockedUserId) {
      await pool.query(
        'DELETE FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?',
        [blockerUserId, blockedUserId]
      );
    },

    async isBlockedEitherWay(userIdA, userIdB) {
      const [[row]] = await pool.query(
        `SELECT 1 FROM user_blocks
         WHERE (blocker_user_id = ? AND blocked_user_id = ?)
            OR (blocker_user_id = ? AND blocked_user_id = ?)
         LIMIT 1`,
        [userIdA, userIdB, userIdB, userIdA]
      );
      return !!row;
    },

    async getBlockPairIds(userId) {
      const [rows] = await pool.query(
        `SELECT blocked_user_id AS id FROM user_blocks WHERE blocker_user_id = ?
         UNION
         SELECT blocker_user_id AS id FROM user_blocks WHERE blocked_user_id = ?`,
        [userId, userId]
      );
      return rows.map((r) => r.id);
    },

    async getMyBlockedUsers(userId) {
      const [rows] = await pool.query(
        `SELECT u.id, u.full_name AS name, ub.created_at AS blockedAt
         FROM user_blocks ub
         INNER JOIN users u ON u.id = ub.blocked_user_id
         WHERE ub.blocker_user_id = ?
         ORDER BY ub.created_at DESC`,
        [userId]
      );
      return rows;
    },

    async createReport({ reporterUserId, reportedUserId, tripId, conversationId, reason, details, severity }) {
      const [result] = await pool.query(
        `INSERT INTO reports (reporter_user_id, reported_user_id, trip_id, conversation_id, reason, details, severity)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [reporterUserId, reportedUserId ?? null, tripId ?? null, conversationId ?? null, reason, details ?? null, severity || 'normal']
      );
      const [[reporter]] = await pool.query('SELECT full_name AS name FROM users WHERE id = ? LIMIT 1', [reporterUserId]);
      const reported = reportedUserId
        ? (await pool.query('SELECT full_name AS name FROM users WHERE id = ? LIMIT 1', [reportedUserId]))[0][0]
        : null;
      return {
        id: result.insertId,
        reporterName: reporter?.name,
        reportedName: reported?.name ?? null,
        reason, details, severity: severity || 'normal', tripId: tripId ?? null
      };
    },

    async createSosEvent({ userId, tripId, latitude, longitude }) {
      const [result] = await pool.query(
        'INSERT INTO sos_events (user_id, trip_id, latitude, longitude) VALUES (?, ?, ?, ?)',
        [userId, tripId, latitude ?? null, longitude ?? null]
      );
      const [[user]] = await pool.query('SELECT full_name AS name, phone FROM users WHERE id = ? LIMIT 1', [userId]);
      const [[trip]] = await pool.query('SELECT title, origin, destination FROM trips WHERE id = ? LIMIT 1', [tripId]);
      return { id: result.insertId, userName: user?.name, userPhone: user?.phone, tripTitle: trip?.title, origin: trip?.origin, destination: trip?.destination };
    },

    // paymentDueMinutes: only for 'awaiting_payment' — how long the seat is held for payment.
    async updateRequestStatus(requestId, status, { paymentDueMinutes = null } = {}) {
      const [[req]] = await pool.query('SELECT trip_id FROM trip_requests WHERE id = ? LIMIT 1', [requestId]);
      if (!req) return null;
      if (status === 'awaiting_payment') {
        await pool.query(
          `UPDATE trip_requests SET status = ?, payment_due_at = DATE_ADD(NOW(), INTERVAL ? MINUTE), payment_reminder_sent_at = NULL WHERE id = ?`,
          [status, paymentDueMinutes, requestId]
        );
      } else {
        await pool.query(`UPDATE trip_requests SET status = ?, payment_due_at = NULL WHERE id = ?`, [status, requestId]);
      }
      // Keep seats_left accurate by recalculating from approved count (+ seats held for payment)
      await pool.query(
        `UPDATE trips SET seats_left = seats_total - (SELECT COUNT(*) FROM trip_requests WHERE trip_id = ? AND status IN ('approved', 'awaiting_payment')) WHERE id = ?`,
        [req.trip_id, req.trip_id]
      );
      const [rows] = await pool.query(`SELECT id, trip_id AS tripId, status FROM trip_requests WHERE id = ?`, [requestId]);
      return rows[0] || null;
    },

    async updateTripStatus(tripId, status) {
      await pool.query(`UPDATE trips SET status = ? WHERE id = ?`, [status, tripId]);
      return this.getTripById(tripId);
    },

    async updateProfile(userId, payload) {
      const fields = [];
      const values = [];
      if (payload.name) { fields.push('full_name = ?'); values.push(payload.name); }
      // Phone is intentionally NOT editable here — it can only be changed via the
      // OTP verify flow (/me/phone/send-otp + /me/phone/verify-otp), which sets
      // phone and phone_verified together atomically. Otherwise a user could edit
      // to an arbitrary unverified number while the verified badge stays true.
      if (payload.city !== undefined) { fields.push('city = ?'); values.push(payload.city); }
      if (payload.bio !== undefined) { fields.push('bio = ?'); values.push(payload.bio); }
      if (payload.role) { fields.push('role = ?'); values.push(payload.role); }
      if (payload.languages !== undefined) { fields.push('languages = ?'); values.push(JSON.stringify(payload.languages)); }
      if (payload.interests !== undefined) { fields.push('interests = ?'); values.push(JSON.stringify(payload.interests)); }
      if (payload.vehicleInfo !== undefined) { fields.push('vehicle_info = ?'); values.push(payload.vehicleInfo || null); }
      if (payload.responseRate !== undefined) { fields.push('response_rate = ?'); values.push(payload.responseRate); }
      if (payload.responseTime !== undefined) { fields.push('response_time = ?'); values.push(payload.responseTime); }
      if (payload.emergencyContactName !== undefined) { fields.push('emergency_contact_name = ?'); values.push(payload.emergencyContactName || null); }
      if (payload.emergencyContactPhone !== undefined) { fields.push('emergency_contact_phone = ?'); values.push(payload.emergencyContactPhone || null); }
      if (payload.emergencyContactEmail !== undefined) { fields.push('emergency_contact_email = ?'); values.push(payload.emergencyContactEmail || null); }
      if (payload.gender !== undefined) {
        const [[cur]] = await pool.query('SELECT gender FROM users WHERE id = ? LIMIT 1', [userId]);
        if (!cur?.gender) { fields.push('gender = ?'); values.push(payload.gender || null); }
      }
      if (!fields.length) return this.getCurrentUser(userId);
      values.push(userId);
      await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
      return this.getCurrentUser(userId);
    },

    async deleteAccount(userId) {
      const [[activeCount]] = await pool.query(
        `SELECT COUNT(*) AS cnt FROM trips WHERE host_user_id = ? AND status IN ('open', 'in_progress')`,
        [userId]
      );
      if (activeCount.cnt > 0) {
        const err = new Error('You have active trips as a host. Cancel or complete them before deleting your account.');
        err.code = 'ACTIVE_TRIPS';
        throw err;
      }
      const anonymizedEmail = `deleted_user_${userId}_${Date.now()}@deleted.coroute.in`;
      await pool.query(
        `UPDATE users SET full_name = 'Deleted User', email = ?, phone = NULL, phone_verified = 0,
          bio = NULL, languages = NULL, interests = NULL, vehicle_info = NULL, city = NULL, deleted_at = NOW()
         WHERE id = ?`,
        [anonymizedEmail, userId]
      );
    },

    async getTripExpenses(tripId) {
      const [expenseRows] = await pool.query(
        `SELECT e.id, e.trip_id AS tripId, e.expense_type AS expenseType, e.amount, e.notes,
                e.paid_by AS paidBy, u.full_name AS paidByName, u.avatar_url AS paidByAvatarUrl,
                e.created_at AS createdAt, e.updated_at AS updatedAt
         FROM trip_expenses e
         INNER JOIN users u ON u.id = e.paid_by
         WHERE e.trip_id = ?
         ORDER BY e.created_at DESC`,
        [tripId]
      );
      if (expenseRows.length === 0) return [];
      const expenseIds = expenseRows.map((r) => r.id);
      const [shareRows] = await pool.query(
        `SELECT s.expense_id AS expenseId, s.user_id AS userId, u.full_name AS userName, u.avatar_url AS userAvatarUrl,
                s.share_amount AS shareAmount, s.status
         FROM expense_shares s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.expense_id IN (?)`,
        [expenseIds]
      );
      const sharesByExpense = new Map();
      for (const row of shareRows) {
        const list = sharesByExpense.get(row.expenseId) || [];
        list.push({ userId: row.userId, userName: row.userName, userAvatarUrl: row.userAvatarUrl, amount: Number(row.shareAmount), status: row.status });
        sharesByExpense.set(row.expenseId, list);
      }
      return expenseRows.map((row) => ({
        id: row.id, tripId: row.tripId, expenseType: row.expenseType, amount: Number(row.amount), notes: row.notes,
        paidBy: row.paidBy, paidByName: row.paidByName, paidByAvatarUrl: row.paidByAvatarUrl,
        createdAt: row.createdAt, updatedAt: row.updatedAt,
        shares: sharesByExpense.get(row.id) || []
      }));
    },

    async getExpenseById(expenseId) {
      const [rows] = await pool.query(
        `SELECT id, trip_id AS tripId, expense_type AS expenseType, amount, notes, paid_by AS paidBy
         FROM trip_expenses WHERE id = ? LIMIT 1`,
        [expenseId]
      );
      return rows[0] ? { ...rows[0], amount: Number(rows[0].amount) } : null;
    },

    async getTripExpensesByIds(expenseIds) {
      if (!expenseIds.length) return [];
      const [expenseRows] = await pool.query(
        `SELECT e.id, e.trip_id AS tripId, e.expense_type AS expenseType, e.amount, e.notes,
                e.paid_by AS paidBy, u.full_name AS paidByName, u.avatar_url AS paidByAvatarUrl,
                e.created_at AS createdAt, e.updated_at AS updatedAt
         FROM trip_expenses e
         INNER JOIN users u ON u.id = e.paid_by
         WHERE e.id IN (?)`,
        [expenseIds]
      );
      if (expenseRows.length === 0) return [];
      const [shareRows] = await pool.query(
        `SELECT s.expense_id AS expenseId, s.user_id AS userId, u.full_name AS userName, u.avatar_url AS userAvatarUrl,
                s.share_amount AS shareAmount, s.status
         FROM expense_shares s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.expense_id IN (?)`,
        [expenseIds]
      );
      const sharesByExpense = new Map();
      for (const row of shareRows) {
        const list = sharesByExpense.get(row.expenseId) || [];
        list.push({ userId: row.userId, userName: row.userName, userAvatarUrl: row.userAvatarUrl, amount: Number(row.shareAmount), status: row.status });
        sharesByExpense.set(row.expenseId, list);
      }
      return expenseRows.map((row) => ({
        id: row.id, tripId: row.tripId, expenseType: row.expenseType, amount: Number(row.amount), notes: row.notes,
        paidBy: row.paidBy, paidByName: row.paidByName, paidByAvatarUrl: row.paidByAvatarUrl,
        createdAt: row.createdAt, updatedAt: row.updatedAt,
        shares: sharesByExpense.get(row.id) || []
      }));
    },

    async addExpense(tripId, payload) {
      const [result] = await pool.query(
        `INSERT INTO trip_expenses (trip_id, expense_type, amount, notes, paid_by) VALUES (?, ?, ?, ?, ?)`,
        [tripId, payload.expenseType, payload.amount, payload.notes || '', payload.paidBy]
      );
      const expenseId = result.insertId;
      if (payload.shares?.length) {
        const values = payload.shares.map((s) => [expenseId, s.userId, s.amount, s.userId === payload.paidBy ? 'self' : 'pending']);
        await pool.query(`INSERT INTO expense_shares (expense_id, user_id, share_amount, status) VALUES ?`, [values]);
      }
      return (await this.getTripExpensesByIds([expenseId]))[0] || null;
    },

    async updateExpense(expenseId, payload) {
      await pool.query(
        `UPDATE trip_expenses SET expense_type = ?, amount = ?, notes = ?, paid_by = ? WHERE id = ?`,
        [payload.expenseType, payload.amount, payload.notes || '', payload.paidBy, expenseId]
      );
      await pool.query(`DELETE FROM expense_shares WHERE expense_id = ?`, [expenseId]);
      if (payload.shares?.length) {
        const values = payload.shares.map((s) => [expenseId, s.userId, s.amount, s.userId === payload.paidBy ? 'self' : 'pending']);
        await pool.query(`INSERT INTO expense_shares (expense_id, user_id, share_amount, status) VALUES ?`, [values]);
      }
      return (await this.getTripExpensesByIds([expenseId]))[0] || null;
    },

    async deleteExpense(expenseId) {
      await pool.query(`DELETE FROM trip_expenses WHERE id = ?`, [expenseId]);
    },

    async markSharePaid(expenseId, userId) {
      await pool.query(
        `UPDATE expense_shares SET status = 'pending_confirmation' WHERE expense_id = ? AND user_id = ? AND status = 'pending'`,
        [expenseId, userId]
      );
      return (await this.getTripExpensesByIds([expenseId]))[0] || null;
    },

    async confirmShareReceived(expenseId, userId) {
      await pool.query(
        `UPDATE expense_shares SET status = 'settled' WHERE expense_id = ? AND user_id = ? AND status = 'pending_confirmation'`,
        [expenseId, userId]
      );
      return (await this.getTripExpensesByIds([expenseId]))[0] || null;
    },

    async disputeShare(expenseId, userId) {
      await pool.query(
        `UPDATE expense_shares SET status = 'disputed' WHERE expense_id = ? AND user_id = ? AND status IN ('pending', 'pending_confirmation')`,
        [expenseId, userId]
      );
      return (await this.getTripExpensesByIds([expenseId]))[0] || null;
    },

    async getTripMessages(tripId) {
      const [rows] = await pool.query(
        `SELECT
          tm.id,
          tm.trip_id AS tripId,
          tm.sender_user_id AS senderId,
          u.full_name AS senderName,
          u.avatar_url AS senderAvatarUrl,
          tm.message,
          tm.created_at AS createdAt
        FROM trip_messages tm
        INNER JOIN users u ON u.id = tm.sender_user_id
        WHERE tm.trip_id = ?
        ORDER BY tm.created_at ASC`,
        [tripId]
      );
      return rows;
    },

    async createMessage(tripId, payload) {
      const senderId = payload.senderId || 1;
      const [[userRows], [insertResult]] = await Promise.all([
        pool.query('SELECT full_name FROM users WHERE id = ? LIMIT 1', [senderId]),
        pool.query(
          'INSERT INTO trip_messages (trip_id, sender_user_id, message) VALUES (?, ?, ?)',
          [tripId, senderId, payload.message]
        )
      ]);
      return {
        id: insertResult.insertId,
        tripId: Number(tripId),
        senderId,
        senderName: userRows?.[0]?.full_name ?? '',
        message: payload.message,
        createdAt: new Date().toISOString()
      };
    },

    async login(payload) {
      const [rows] = await pool.query(
        `SELECT id, full_name AS name, email, phone, city, bio, role, gender, rating, is_verified AS verified, email_verified AS emailVerified, phone_verified AS phoneVerified,
                languages, interests, vehicle_info AS vehicleInfo, avatar_url AS avatarUrl, created_at AS memberSince, deleted_at AS deletedAt, password_hash AS passwordHash
         FROM users WHERE email = ? LIMIT 1`,
        [payload.email]
      );
      const user = rows[0] || null;
      if (!user || !verifyPassword(payload.password || '', user.passwordHash) || user.deletedAt) {
        return null;
      }
      delete user.passwordHash;
      delete user.deletedAt;
      return normalizeUser({
        ...user,
        languages: typeof user.languages === 'string' ? JSON.parse(user.languages) : (user.languages || null),
        interests: typeof user.interests === 'string' ? JSON.parse(user.interests) : (user.interests || null),
        memberSince: user.memberSince ? (user.memberSince instanceof Date ? user.memberSince : new Date(user.memberSince)).toISOString().slice(0, 10) : null
      });
    },

    async register(payload) {
      const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [payload.email]);
      if (existing.length > 0) {
        const err = new Error('This email address is already registered.');
        err.code = 'EMAIL_EXISTS';
        throw err;
      }
      const [result] = await pool.query(
        `INSERT INTO users (full_name, email, phone, city, role, gender, rating, is_verified, password_hash) VALUES (?, ?, ?, ?, ?, ?, 5, 0, ?)`,
        [payload.name, payload.email, payload.phone, payload.city, payload.role || 'traveler', payload.gender || null, hashPassword(payload.password)]
      );
      const [rows] = await pool.query(
        `SELECT id, full_name AS name, email, phone, city, role, gender, rating, is_verified AS verified, email_verified AS emailVerified, phone_verified AS phoneVerified FROM users WHERE id = ?`,
        [result.insertId]
      );
      return normalizeUser(rows[0] || null);
    },

    // ── Booking fee ──────────────────────────────────────────────────────────

    async hasPaidBookingFee(tripId, userId) {
      const [[row]] = await pool.query(
        `SELECT id FROM booking_fees WHERE trip_id = ? AND user_id = ? AND status = 'paid' LIMIT 1`,
        [tripId, userId]
      );
      return !!row;
    },

    async createBookingFeeOrder(tripId, userId, amount, provider) {
      const [result] = await pool.query(
        `INSERT INTO booking_fees (trip_id, user_id, amount, status, provider) VALUES (?, ?, ?, 'created', ?)`,
        [tripId, userId, amount, provider]
      );
      return this.getBookingFeeOrder(result.insertId);
    },

    async getBookingFeeOrder(id) {
      const [[row]] = await pool.query(
        `SELECT id, trip_id AS tripId, user_id AS userId, amount, status, provider,
                provider_order_id AS providerOrderId, provider_payment_id AS providerPaymentId
         FROM booking_fees WHERE id = ? LIMIT 1`,
        [id]
      );
      return row || null;
    },

    async markBookingFeePaid(id, providerPaymentId) {
      const [result] = await pool.query(
        `UPDATE booking_fees SET status = 'paid', provider_payment_id = ?, paid_at = NOW() WHERE id = ? AND status = 'created'`,
        [providerPaymentId, id]
      );
      return result.affectedRows === 1;
    },

    // Marks paid fees refunded (one user, or everyone on the trip) and returns the affected user ids.
    async refundBookingFees(tripId, userId = null) {
      const [rows] = await pool.query(
        `SELECT id, user_id AS userId FROM booking_fees WHERE trip_id = ? AND status = 'paid' ${userId ? 'AND user_id = ?' : ''}`,
        userId ? [tripId, userId] : [tripId]
      );
      if (!rows.length) return [];
      await pool.query(`UPDATE booking_fees SET status = 'refunded' WHERE id IN (?)`, [rows.map((r) => r.id)]);
      return rows.map((r) => r.userId);
    },

    async getRequestForTripUser(tripId, userId) {
      const [[row]] = await pool.query(
        `SELECT id, status FROM trip_requests WHERE trip_id = ? AND traveler_user_id = ? LIMIT 1`,
        [tripId, userId]
      );
      return row || null;
    },

    // Unpaid holds past their deadline (optionally for one trip) — the caller expires them.
    async getOverdueBookingHolds(tripId = null) {
      const [rows] = await pool.query(
        `SELECT id FROM trip_requests
         WHERE status = 'awaiting_payment' AND payment_due_at <= NOW() ${tripId ? 'AND trip_id = ?' : ''}`,
        tripId ? [tripId] : []
      );
      return rows.map((r) => r.id);
    },

    // Holds with under `minutes` left that haven't had their reminder yet; marks them as reminded.
    async claimBookingHoldsNeedingReminder(minutes) {
      const [rows] = await pool.query(
        `SELECT id FROM trip_requests
         WHERE status = 'awaiting_payment' AND payment_reminder_sent_at IS NULL
           AND payment_due_at > NOW() AND payment_due_at <= DATE_ADD(NOW(), INTERVAL ? MINUTE)`,
        [minutes]
      );
      if (rows.length) {
        await pool.query(`UPDATE trip_requests SET payment_reminder_sent_at = NOW() WHERE id IN (?)`, [rows.map((r) => r.id)]);
      }
      return rows.map((r) => r.id);
    },

    // Whether two users already have a reason to talk, so starting a chat needs no booking fee:
    // an existing conversation, a shared trip (host or approved traveler on both sides), a request
    // from the other user on one of the requester's trips, or a booking fee paid on the other's trip.
    async canMessageWithoutFee(requesterId, otherUserId) {
      const [[row]] = await pool.query(
        `SELECT
           EXISTS(SELECT 1 FROM conversations
                  WHERE (user_one_id = ? AND user_two_id = ?) OR (user_one_id = ? AND user_two_id = ?)) AS hasConversation,
           EXISTS(SELECT 1 FROM trip_requests tr INNER JOIN trips t ON t.id = tr.trip_id
                  WHERE t.host_user_id = ? AND tr.traveler_user_id = ?) AS requestedMyTrip,
           EXISTS(SELECT 1 FROM trips t INNER JOIN trip_requests tr ON tr.trip_id = t.id
                  WHERE t.host_user_id = ? AND tr.traveler_user_id = ? AND tr.status = 'approved') AS onTheirTrip,
           EXISTS(SELECT 1 FROM trip_requests a INNER JOIN trip_requests b ON a.trip_id = b.trip_id
                  WHERE a.traveler_user_id = ? AND b.traveler_user_id = ? AND a.status = 'approved' AND b.status = 'approved') AS coTravelers,
           EXISTS(SELECT 1 FROM booking_fees f INNER JOIN trips t ON t.id = f.trip_id
                  WHERE f.user_id = ? AND t.host_user_id = ? AND f.status = 'paid') AS paidFee`,
        [requesterId, otherUserId, otherUserId, requesterId,
         requesterId, otherUserId,
         otherUserId, requesterId,
         requesterId, otherUserId,
         requesterId, otherUserId]
      );
      return Object.values(row).some((v) => Number(v) === 1);
    },

    // Find-or-create for Google sign-in. Matching order: google_sub, then (only when Google
    // vouches for the email) an existing account with that email, which gets linked.
    async loginWithGoogle({ sub, email, emailVerified, name }) {
      const [bySub] = await pool.query('SELECT id, deleted_at AS deletedAt FROM users WHERE google_sub = ? LIMIT 1', [sub]);
      let row = bySub[0] || null;
      let created = false;
      if (!row && emailVerified) {
        const [byEmail] = await pool.query('SELECT id, deleted_at AS deletedAt FROM users WHERE email = ? LIMIT 1', [email]);
        row = byEmail[0] || null;
        if (row) {
          await pool.query('UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ?', [sub, row.id]);
        }
      }
      if (!row) {
        if (!emailVerified) {
          const err = new Error('Your Google email address is not verified.');
          err.code = 'GOOGLE_EMAIL_UNVERIFIED';
          throw err;
        }
        const [result] = await pool.query(
          `INSERT INTO users (full_name, email, role, rating, is_verified, email_verified, google_sub, password_hash) VALUES (?, ?, 'traveler', 5, 0, 1, ?, NULL)`,
          [String(name || email.split('@')[0]).slice(0, 120), email, sub]
        );
        row = { id: result.insertId, deletedAt: null };
        created = true;
      }
      if (row.deletedAt) return null;
      return { user: await this.getCurrentUser(row.id), created };
    },

    // One-time fill of the fields Google doesn't provide. Never overwrites an existing
    // phone or gender (phone changes go through OTP; gender is locked once set).
    async completeProfile(userId, { phone, city, gender, role }) {
      await pool.query(
        `UPDATE users SET
           phone = COALESCE(phone, ?),
           city = ?,
           gender = COALESCE(gender, ?),
           role = COALESCE(?, role)
         WHERE id = ?`,
        [phone, city, gender, role || null, userId]
      );
      return this.getCurrentUser(userId);
    },

    async getCurrentUser(userId) {
      const [rows] = await pool.query(
        `SELECT id, full_name AS name, email, phone, city, bio, role, gender, rating, is_verified AS verified, email_verified AS emailVerified, phone_verified AS phoneVerified,
                languages, interests, vehicle_info AS vehicleInfo, avatar_url AS avatarUrl, response_rate AS responseRate, response_time AS responseTime, created_at AS memberSince
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (!rows[0]) return null;
      const row = rows[0];
      return normalizeUser({
        ...row,
        languages: typeof row.languages === 'string' ? JSON.parse(row.languages) : (row.languages || null),
        interests: typeof row.interests === 'string' ? JSON.parse(row.interests) : (row.interests || null),
        responseRate: row.responseRate != null ? Number(row.responseRate) : null,
        responseTime: row.responseTime || null,
        memberSince: row.memberSince ? (row.memberSince instanceof Date ? row.memberSince : new Date(row.memberSince)).toISOString().slice(0, 10) : null
      });
    },

    async updateTrip(tripId, payload) {
      // Lock core route/date fields for in-progress trips
      const [[cur]] = await pool.query(
        'SELECT status, verification_state AS verificationState FROM trips WHERE id = ? LIMIT 1',
        [tripId]
      );
      if (cur?.status === 'in_progress') {
        delete payload.origin;
        delete payload.destination;
        delete payload.departureDate;
        delete payload.departureTime;
      }

      // Changing the departure date/time while the trip is mid-verification (or was auto-closed
      // awaiting a verdict) is a postponement — reopen the trip against the new date and clear
      // whatever exceptional state it was in, rather than letting stale votes/timers carry over.
      const isPostponing = (payload.departureDate !== undefined || payload.departureTime !== undefined)
        && cur?.verificationState && cur.verificationState !== 'not_required';

      const fields = [];
      const values = [];
      if (isPostponing) {
        fields.push('status = ?', 'verification_state = ?', 'verification_prompt_sent_at = NULL', 'outcome = NULL', 'outcome_set_at = NULL', 'postponed_at = NOW()');
        values.push('open', 'not_required');
      }
      if (payload.title !== undefined) { fields.push('title = ?'); values.push(payload.title); }
      if (payload.origin !== undefined) { fields.push('origin = ?'); values.push(payload.origin); }
      if (payload.destination !== undefined) { fields.push('destination = ?'); values.push(payload.destination); }
      if (payload.title === undefined && (payload.origin !== undefined || payload.destination !== undefined)) {
        const [[cur]] = await pool.query('SELECT origin, destination FROM trips WHERE id = ? LIMIT 1', [tripId]);
        if (cur) {
          const o = payload.origin ?? cur.origin;
          const d = payload.destination ?? cur.destination;
          fields.push('title = ?');
          values.push(`${o} to ${d} Shared Trip`);
        }
      }
      if (payload.departureDate !== undefined) { fields.push('departure_date = ?'); values.push(payload.departureDate); }
      if (payload.departureTime !== undefined) { fields.push('departure_time = ?'); values.push(payload.departureTime); }
      if (payload.endDate !== undefined) { fields.push('end_date = ?'); values.push(payload.endDate || null); }
      if (payload.tripType !== undefined) { fields.push('trip_type = ?'); values.push(payload.tripType); }
      if (payload.seatsTotal !== undefined) { fields.push('seats_total = ?'); values.push(payload.seatsTotal); }
      if (payload.estimatedSplit !== undefined) { fields.push('estimated_split = ?'); values.push(payload.estimatedSplit); }
      if (payload.vibe !== undefined) { fields.push('vibe = ?'); values.push(payload.vibe); }
      if (payload.travelMode !== undefined) { fields.push('travel_mode = ?'); values.push(payload.travelMode); }
      if (payload.description !== undefined) { fields.push('description = ?'); values.push(payload.description); }
      if (payload.meetingPoint !== undefined) { fields.push('meeting_point = ?'); values.push(payload.meetingPoint); }
      if (payload.genderPreference !== undefined) { fields.push('gender_preference = ?'); values.push(payload.genderPreference); }
      if (payload.category !== undefined) { fields.push('category = ?'); values.push(payload.category); }
      if (payload.rules !== undefined) { fields.push('rules = ?'); values.push(JSON.stringify(payload.rules)); }
      if (payload.itinerary !== undefined) { fields.push('itinerary = ?'); values.push(JSON.stringify(payload.itinerary)); }
      if (payload.tags !== undefined) { fields.push('tags = ?'); values.push(JSON.stringify(payload.tags)); }
      // Route map coordinates are geocoded from origin/destination/meetingPoint/itinerary,
      // so any change to those must invalidate the cache — the next trip-detail view re-geocodes.
      if (payload.origin !== undefined || payload.destination !== undefined || payload.meetingPoint !== undefined || payload.itinerary !== undefined) {
        fields.push('route_points = NULL');
      }
      if (!fields.length) return this.getTripById(tripId);
      values.push(tripId);
      await pool.query(`UPDATE trips SET ${fields.join(', ')} WHERE id = ?`, values);
      if (payload.seatsTotal !== undefined) {
        // Keep seats_left accurate whenever the total seat count changes
        await pool.query(
          `UPDATE trips SET seats_left = seats_total - (SELECT COUNT(*) FROM trip_requests WHERE trip_id = ? AND status = 'approved') WHERE id = ?`,
          [tripId, tripId]
        );
      }
      return this.getTripById(tripId);
    },

    async getTopHosts(limit = 6) {
      const [rows] = await pool.query(
        `SELECT
          u.id,
          u.full_name        AS name,
          u.rating,
          u.is_verified      AS verified,
          u.avatar_url       AS avatarUrl,
          u.city,
          u.bio,
          u.created_at       AS memberSince,
          COUNT(DISTINCT CASE WHEN t.status IN ('open','completed') THEN t.id END) AS tripsHosted,
          COUNT(DISTINCT CASE WHEN t.status = 'completed' THEN t.id END)           AS tripsCompleted,
          COUNT(DISTINCT tr.trip_id)                                                 AS tripsTravelled,
          COUNT(DISTINCT r.id)                                                       AS reviewCount
        FROM users u
        LEFT JOIN trips t
          ON t.host_user_id = u.id AND t.status != 'draft'
        LEFT JOIN trip_requests tr
          ON tr.traveler_user_id = u.id AND tr.status = 'approved'
        LEFT JOIN reviews r
          ON r.reviewee_user_id = u.id
        WHERE u.rating >= 4.0 AND u.is_verified = 1
        GROUP BY u.id, u.full_name, u.rating, u.is_verified, u.avatar_url, u.city, u.bio, u.created_at
        HAVING tripsHosted >= 1
        ORDER BY u.rating DESC, reviewCount DESC
        LIMIT ?`,
        [limit]
      );
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        rating: Number(r.rating),
        verified: Boolean(r.verified),
        avatarUrl: r.avatarUrl || null,
        city: r.city || null,
        bio: r.bio || null,
        memberSince: r.memberSince ? String(r.memberSince).slice(0, 7) : null,
        tripsHosted: Number(r.tripsHosted),
        tripsCompleted: Number(r.tripsCompleted),
        tripsTravelled: Number(r.tripsTravelled),
        reviewCount: Number(r.reviewCount),
      }));
    },

    // For the landing page's "Meet our hosts" section — deliberately looser than getTopHosts
    // (no rating/verification threshold), since that's a leaderboard for the dedicated /hosts
    // directory page, while this just needs to show real people who've actually hosted a trip.
    // The card itself already shows a verified badge conditionally, so nothing dishonest here.
    async getFeaturedHosts(limit = 6) {
      const [rows] = await pool.query(
        `SELECT
          u.id,
          u.full_name        AS name,
          u.rating,
          u.is_verified      AS verified,
          u.avatar_url       AS avatarUrl,
          u.city,
          u.bio,
          u.created_at       AS memberSince,
          COUNT(DISTINCT CASE WHEN t.status IN ('open','completed') THEN t.id END) AS tripsHosted,
          COUNT(DISTINCT CASE WHEN t.status = 'completed' THEN t.id END)           AS tripsCompleted,
          COUNT(DISTINCT tr.trip_id)                                                 AS tripsTravelled,
          COUNT(DISTINCT r.id)                                                       AS reviewCount
        FROM users u
        INNER JOIN trips t
          ON t.host_user_id = u.id AND t.status != 'draft'
        LEFT JOIN trip_requests tr
          ON tr.traveler_user_id = u.id AND tr.status = 'approved'
        LEFT JOIN reviews r
          ON r.reviewee_user_id = u.id
        GROUP BY u.id, u.full_name, u.rating, u.is_verified, u.avatar_url, u.city, u.bio, u.created_at
        ORDER BY u.is_verified DESC, u.rating DESC, reviewCount DESC
        LIMIT ?`,
        [limit]
      );
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        rating: Number(r.rating),
        verified: Boolean(r.verified),
        avatarUrl: r.avatarUrl || null,
        city: r.city || null,
        bio: r.bio || null,
        memberSince: r.memberSince ? String(r.memberSince).slice(0, 7) : null,
        tripsHosted: Number(r.tripsHosted),
        tripsCompleted: Number(r.tripsCompleted),
        tripsTravelled: Number(r.tripsTravelled),
        reviewCount: Number(r.reviewCount),
      }));
    },

    // Real users for the landing page's trust-badge avatar stack — deliberately looser than
    // getTopHosts (no rating/hosting threshold), since it's just "real people on the platform,"
    // not a leaderboard. Prioritizes users who've actually uploaded a photo.
    async getCommunityAvatars(limit = 5) {
      const [rows] = await pool.query(
        `SELECT id, full_name AS name, avatar_url AS avatarUrl
         FROM users
         WHERE deleted_at IS NULL
         ORDER BY (avatar_url IS NOT NULL) DESC, created_at DESC
         LIMIT ?`,
        [limit]
      );
      return rows.map(r => ({ id: r.id, name: r.name, avatarUrl: r.avatarUrl || null }));
    },

    async getLandingReviews(limit = 8) {
      const [rows] = await pool.query(
        `SELECT r.id, r.rating, r.comment,
                ru.full_name AS reviewerName,
                ru.avatar_url AS reviewerAvatarUrl,
                t.destination
         FROM reviews r
         INNER JOIN users ru ON ru.id = r.reviewer_user_id
         INNER JOIN trips  t  ON t.id  = r.trip_id
         WHERE r.comment IS NOT NULL AND TRIM(r.comment) != ''
         ORDER BY r.created_at DESC
         LIMIT ?`,
        [limit]
      );
      return rows;
    },

    async getTripReviews(tripId) {
      const [rows] = await pool.query(
        `SELECT r.id, r.trip_id AS tripId, r.reviewer_user_id AS reviewerUserId,
          ru.full_name AS reviewerName, ru.avatar_url AS reviewerAvatarUrl, r.reviewee_user_id AS revieweeUserId,
          re.full_name AS revieweeName, r.rating, r.comment, r.created_at AS createdAt,
          (
            SELECT COUNT(DISTINCT t2.id)
            FROM trips t2
            WHERE (
              (t2.host_user_id = r.reviewer_user_id AND EXISTS (
                SELECT 1 FROM trip_requests tr2
                WHERE tr2.trip_id = t2.id AND tr2.traveler_user_id = r.reviewee_user_id AND tr2.status = 'approved'
              ))
              OR
              (t2.host_user_id = r.reviewee_user_id AND EXISTS (
                SELECT 1 FROM trip_requests tr2
                WHERE tr2.trip_id = t2.id AND tr2.traveler_user_id = r.reviewer_user_id AND tr2.status = 'approved'
              ))
            )
          ) AS tripsWithHost
         FROM reviews r
         INNER JOIN users ru ON ru.id = r.reviewer_user_id
         INNER JOIN users re ON re.id = r.reviewee_user_id
         WHERE r.trip_id = ?
         ORDER BY r.created_at DESC`,
        [tripId]
      );
      return rows.map(r => ({ ...r, tripsWithHost: Number(r.tripsWithHost) }));
    },

    async submitReview(tripId, reviewerUserId, revieweeUserId, rating, comment) {
      const [[trip]] = await pool.query('SELECT status FROM trips WHERE id = ? LIMIT 1', [tripId]);
      if (!trip || trip.status !== 'completed') {
        throw Object.assign(new Error('Trip not completed'), { code: 'TRIP_NOT_COMPLETED' });
      }
      if (Number(reviewerUserId) === Number(revieweeUserId)) {
        throw Object.assign(new Error('Cannot review yourself'), { code: 'SELF_REVIEW' });
      }
      const [[hostRow]] = await pool.query('SELECT id FROM trips WHERE id = ? AND host_user_id = ? LIMIT 1', [tripId, reviewerUserId]);
      const [[travelerRow]] = await pool.query('SELECT id FROM trip_requests WHERE trip_id = ? AND traveler_user_id = ? AND status = "approved" LIMIT 1', [tripId, reviewerUserId]);
      if (!hostRow && !travelerRow) {
        throw Object.assign(new Error('Not a participant'), { code: 'NOT_PARTICIPANT' });
      }
      const [result] = await pool.query(
        'INSERT INTO reviews (trip_id, reviewer_user_id, reviewee_user_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
        [tripId, reviewerUserId, revieweeUserId, rating, comment || null]
      );
      await pool.query(
        'UPDATE users SET rating = (SELECT ROUND(AVG(rating),1) FROM reviews WHERE reviewee_user_id = ?) WHERE id = ?',
        [revieweeUserId, revieweeUserId]
      );
      return { id: result.insertId };
    },

    async submitContactMessage({ name, email, subject, message }) {
      const [result] = await pool.query(
        'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
        [name, email, subject, message]
      );
      return { id: result.insertId };
    },

    async getUserById(userId) {
      const [rows] = await pool.query(
        `SELECT u.id, u.full_name AS name, u.city, u.role, u.gender, u.rating, u.is_verified AS verified, u.bio,
          u.languages, u.interests, u.vehicle_info AS vehicleInfo, u.avatar_url AS avatarUrl,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS reviewCount
         FROM users u WHERE u.id = ? LIMIT 1`,
        [userId]
      );
      if (!rows[0]) return null;
      const row = rows[0];
      return {
        ...row,
        rating: Number(row.rating),
        verified: Boolean(row.verified),
        reviewCount: Number(row.reviewCount),
        languages: typeof row.languages === 'string' ? JSON.parse(row.languages) : (row.languages || null),
        interests: typeof row.interests === 'string' ? JSON.parse(row.interests) : (row.interests || null)
      };
    },

    async getUserReviews(userId) {
      const [rows] = await pool.query(
        `SELECT r.id, r.trip_id AS tripId, t.title AS tripTitle,
          r.reviewer_user_id AS reviewerUserId, ru.full_name AS reviewerName, ru.avatar_url AS reviewerAvatarUrl,
          r.rating, r.comment, r.created_at AS createdAt
         FROM reviews r
         INNER JOIN users ru ON ru.id = r.reviewer_user_id
         INNER JOIN trips t ON t.id = r.trip_id
         WHERE r.reviewee_user_id = ?
         ORDER BY r.created_at DESC`,
        [userId]
      );
      return rows;
    },

    async createEmailVerificationToken(userId) {
      const [[user]] = await pool.query('SELECT id, email FROM users WHERE id = ? LIMIT 1', [userId]);
      if (!user) return null;
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await pool.query(
        'UPDATE email_verification_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
        [userId]
      );
      await pool.query(
        'INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [userId, tokenHash, expiresAt]
      );
      return { email: user.email, rawToken };
    },

    async verifyEmailToken(rawToken) {
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const [[row]] = await pool.query(
        'SELECT id, user_id, expires_at, used_at FROM email_verification_tokens WHERE token_hash = ? LIMIT 1',
        [tokenHash]
      );
      if (!row || row.used_at || new Date(row.expires_at) < new Date()) return false;
      await pool.query('UPDATE users SET email_verified = 1 WHERE id = ?', [row.user_id]);
      await pool.query('UPDATE email_verification_tokens SET used_at = NOW() WHERE id = ?', [row.id]);
      return true;
    },

    async createPasswordResetToken(email) {
      const [[user]] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (!user) return null;
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await pool.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
        [user.id]
      );
      await pool.query(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [user.id, tokenHash, expiresAt]
      );
      return { email, rawToken };
    },

    async resetPasswordByToken(rawToken, newPassword) {
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const [[row]] = await pool.query(
        'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1',
        [tokenHash]
      );
      if (!row || row.used_at || new Date(row.expires_at) < new Date()) return null;
      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), row.user_id]);
      await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [row.id]);
      const [[user]] = await pool.query('SELECT email, full_name AS name FROM users WHERE id = ? LIMIT 1', [row.user_id]);
      return user;
    },

    async getUserTrips(userId) {
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.title,
          t.origin,
          t.destination,
          t.departure_date AS departureDate,
          t.departure_time AS departureTime,
          t.end_date AS endDate,
          t.trip_type AS tripType,
          t.seats_total AS seatsTotal,
          t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit,
          t.vibe,
          t.travel_mode AS travelMode,
          t.status,
          t.gender_preference AS genderPreference,
          t.category,
          t.description,
          t.meeting_point AS meetingPoint,
          t.custom_image_url AS customImageUrl,
          t.verification_state AS verificationState,
          t.outcome,
          u.id AS hostId,
          u.full_name AS hostName,
          u.rating AS hostRating,
          u.is_verified AS hostVerified,
          u.avatar_url AS hostAvatarUrl,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS hostReviewCount,
          (SELECT COUNT(*) FROM trip_requests WHERE trip_id = t.id AND status = 'approved') AS approvedTravelerCount,
          tr.id AS requestId,
          tr.status AS requestStatus,
          tr.created_at AS requestedAt,
          tr.updated_at AS respondedAt,
          (SELECT COUNT(*) FROM reviews r WHERE r.trip_id = t.id AND r.reviewer_user_id = ?) AS reviewCount
        FROM trip_requests tr
        INNER JOIN trips t ON t.id = tr.trip_id
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE tr.traveler_user_id = ?
        ORDER BY t.departure_date, t.departure_time`,
        [userId, userId]
      );
      const tripIds = rows.map((row) => row.id);
      const travelersByTrip = new Map();
      if (tripIds.length > 0) {
        const [travelerRows] = await pool.query(
          `SELECT tr.trip_id AS tripId, u.full_name AS name, u.avatar_url AS avatarUrl
           FROM trip_requests tr INNER JOIN users u ON u.id = tr.traveler_user_id
           WHERE tr.trip_id IN (?) AND tr.status = 'approved'
           ORDER BY tr.created_at`,
          [tripIds]
        );
        for (const t of travelerRows) {
          if (!travelersByTrip.has(t.tripId)) travelersByTrip.set(t.tripId, []);
          travelersByTrip.get(t.tripId).push({ name: t.name, avatarUrl: t.avatarUrl || null });
        }
      }
      return rows.map((row) => ({
        ...row,
        requestStatus: row.requestStatus,
        hasReviewed: Number(row.reviewCount) > 0,
        memberCount: Number(row.approvedTravelerCount) + 1,
        travelers: travelersByTrip.get(row.id) || [],
        host: {
          id: row.hostId,
          name: row.hostName,
          rating: Number(row.hostRating),
          verified: Boolean(row.hostVerified),
          avatarUrl: row.hostAvatarUrl || null,
          reviewCount: Number(row.hostReviewCount)
        }
      }));
    },

    async getPublicUserTrips(userId) {
      const [hosted] = await pool.query(
        `SELECT t.id, t.title, t.origin, t.destination,
           t.departure_date AS departureDate, t.departure_time AS departureTime, t.end_date AS endDate, t.trip_type AS tripType,
           t.seats_total AS seatsTotal, t.seats_left AS seatsLeft,
           t.estimated_split AS estimatedSplit, t.vibe, t.travel_mode AS travelMode,
           t.status, t.category, t.custom_image_url AS customImageUrl,
           u.id AS hostId, u.full_name AS hostName, u.rating AS hostRating, u.is_verified AS hostVerified, u.avatar_url AS hostAvatarUrl
         FROM trips t INNER JOIN users u ON u.id = t.host_user_id
         WHERE t.host_user_id = ? AND t.status NOT IN ('draft','cancelled')
         ORDER BY t.departure_date DESC`,
        [userId]
      );
      const [[{ traveledCount }]] = await pool.query(
        `SELECT COUNT(*) AS traveledCount FROM trip_requests tr
         INNER JOIN trips t ON t.id = tr.trip_id
         WHERE tr.traveler_user_id = ? AND tr.status = 'approved' AND t.status = 'completed'`,
        [userId]
      );
      return {
        hosted: hosted.map(row => ({
          ...row,
          host: { id: row.hostId, name: row.hostName, rating: Number(row.hostRating), verified: Boolean(row.hostVerified), avatarUrl: row.hostAvatarUrl || null }
        })),
        traveledCount: Number(traveledCount)
      };
    },

    async getSavedTrips(userId) {
      const [rows] = await pool.query(
        `SELECT
          t.id, t.title, t.origin, t.destination,
          t.departure_date AS departureDate, t.departure_time AS departureTime, t.end_date AS endDate, t.trip_type AS tripType,
          t.seats_total AS seatsTotal, t.seats_left AS seatsLeft,
          t.estimated_split AS estimatedSplit, t.vibe, t.travel_mode AS travelMode,
          t.status, t.gender_preference AS genderPreference, t.category,
          t.description, t.meeting_point AS meetingPoint, t.custom_image_url AS customImageUrl,
          u.id AS hostId, u.full_name AS hostName, u.rating AS hostRating, u.is_verified AS hostVerified, u.avatar_url AS hostAvatarUrl,
          (SELECT COUNT(*) FROM reviews WHERE reviewee_user_id = u.id) AS hostReviewCount,
          st.created_at AS savedAt
        FROM saved_trips st
        INNER JOIN trips t ON t.id = st.trip_id
        INNER JOIN users u ON u.id = t.host_user_id
        WHERE st.user_id = ?
        ORDER BY st.created_at DESC`,
        [userId]
      );
      return rows.map(row => ({
        ...row,
        host: { id: row.hostId, name: row.hostName, rating: Number(row.hostRating), verified: Boolean(row.hostVerified), avatarUrl: row.hostAvatarUrl || null, reviewCount: Number(row.hostReviewCount) }
      }));
    },

    async saveTrip(userId, tripId) {
      await pool.query(
        `INSERT IGNORE INTO saved_trips (user_id, trip_id) VALUES (?, ?)`,
        [userId, tripId]
      );
    },

    async unsaveTrip(userId, tripId) {
      await pool.query(
        `DELETE FROM saved_trips WHERE user_id = ? AND trip_id = ?`,
        [userId, tripId]
      );
    },

    async isTripSaved(userId, tripId) {
      const [[row]] = await pool.query(
        `SELECT id FROM saved_trips WHERE user_id = ? AND trip_id = ? LIMIT 1`,
        [userId, tripId]
      );
      return !!row;
    },

    async createNotification(userId, type, title, body, tripId = null, conversationId = null) {
      const [result] = await pool.query(
        `INSERT INTO notifications (user_id, type, title, body, trip_id, conversation_id) VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, type, title, body || null, tripId || null, conversationId || null]
      );
      return result.insertId;
    },

    async getNotifications(userId, limit = 20) {
      const [rows] = await pool.query(
        `SELECT id, type, title, body, trip_id AS tripId, conversation_id AS conversationId, read_at AS readAt, created_at AS createdAt
         FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
        [userId, limit]
      );
      return rows;
    },

    async getUnreadCount(userId) {
      const [[row]] = await pool.query(
        `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL`,
        [userId]
      );
      return Number(row.count);
    },

    async markAllNotificationsRead(userId) {
      await pool.query(
        `UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL`,
        [userId]
      );
    },

    async findOrCreateConversation(userAId, userBId, tripId = null) {
      const userOneId = Math.min(Number(userAId), Number(userBId));
      const userTwoId = Math.max(Number(userAId), Number(userBId));
      const [[existing]] = await pool.query(
        `SELECT id, user_one_id AS userOneId, user_two_id AS userTwoId, trip_id AS tripId
         FROM conversations WHERE user_one_id = ? AND user_two_id = ? LIMIT 1`,
        [userOneId, userTwoId]
      );
      if (existing) return existing;
      const [result] = await pool.query(
        `INSERT INTO conversations (user_one_id, user_two_id, trip_id) VALUES (?, ?, ?)`,
        [userOneId, userTwoId, tripId || null]
      );
      return { id: result.insertId, userOneId, userTwoId, tripId: tripId || null };
    },

    async getConversationById(conversationId) {
      const [[row]] = await pool.query(
        `SELECT id, user_one_id AS userOneId, user_two_id AS userTwoId, trip_id AS tripId
         FROM conversations WHERE id = ? LIMIT 1`,
        [conversationId]
      );
      return row || null;
    },

    async getUserConversations(userId) {
      const uid = Number(userId);
      const [rows] = await pool.query(
        `SELECT
          c.id,
          CASE WHEN c.user_one_id = ? THEN c.user_two_id ELSE c.user_one_id END AS otherUserId,
          ou.full_name AS otherUserName,
          ou.avatar_url AS otherUserAvatarUrl,
          ou.role AS otherUserRole,
          c.trip_id AS tripId,
          t.title AS tripTitle,
          c.last_message_at AS lastMessageAt,
          (SELECT dm.message FROM direct_messages dm WHERE dm.conversation_id = c.id ORDER BY dm.created_at DESC LIMIT 1) AS lastMessage,
          (SELECT COUNT(*) FROM direct_messages dm2 WHERE dm2.conversation_id = c.id AND dm2.sender_user_id != ? AND dm2.read_at IS NULL) AS unreadCount
        FROM conversations c
        INNER JOIN users ou ON ou.id = (CASE WHEN c.user_one_id = ? THEN c.user_two_id ELSE c.user_one_id END)
        LEFT JOIN trips t ON t.id = c.trip_id
        WHERE c.user_one_id = ? OR c.user_two_id = ?
        ORDER BY c.last_message_at DESC`,
        [uid, uid, uid, uid, uid]
      );
      return rows.map((r) => ({ ...r, unreadCount: Number(r.unreadCount) }));
    },

    async getMyTripChats(userId) {
      const uid = Number(userId);
      const [rows] = await pool.query(
        `SELECT
          t.id,
          t.title,
          t.origin,
          t.destination,
          t.status,
          lm.message AS lastMessage,
          lm.created_at AS lastMessageAt,
          lm.sender_user_id AS lastSenderId,
          su.full_name AS lastSenderName,
          t.custom_image_url AS customImageUrl
        FROM trips t
        LEFT JOIN (
          SELECT tm1.trip_id, tm1.message, tm1.created_at, tm1.sender_user_id
          FROM trip_messages tm1
          INNER JOIN (SELECT trip_id, MAX(created_at) AS maxc FROM trip_messages GROUP BY trip_id) latest
            ON tm1.trip_id = latest.trip_id AND tm1.created_at = latest.maxc
        ) lm ON lm.trip_id = t.id
        LEFT JOIN users su ON su.id = lm.sender_user_id
        WHERE (t.host_user_id = ?
           OR t.id IN (SELECT trip_id FROM trip_requests WHERE traveler_user_id = ? AND status = 'approved'))
          AND (lm.created_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM trip_requests WHERE trip_id = t.id AND status = 'approved'))
        ORDER BY COALESCE(lm.created_at, t.created_at) DESC`,
        [uid, uid]
      );
      return rows;
    },

    async getConversationMessages(conversationId) {
      const [rows] = await pool.query(
        `SELECT
          dm.id,
          dm.conversation_id AS conversationId,
          dm.sender_user_id AS senderId,
          u.full_name AS senderName,
          u.avatar_url AS senderAvatarUrl,
          dm.message,
          dm.read_at AS readAt,
          dm.created_at AS createdAt
        FROM direct_messages dm
        INNER JOIN users u ON u.id = dm.sender_user_id
        WHERE dm.conversation_id = ?
        ORDER BY dm.created_at ASC`,
        [conversationId]
      );
      return rows;
    },

    async createDirectMessage(conversationId, senderId, message) {
      const [[senderRow], [insertResult]] = await Promise.all([
        pool.query('SELECT full_name FROM users WHERE id = ? LIMIT 1', [senderId]),
        pool.query(
          'INSERT INTO direct_messages (conversation_id, sender_user_id, message) VALUES (?, ?, ?)',
          [conversationId, senderId, message]
        )
      ]);
      await pool.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [conversationId]);
      return {
        id: insertResult.insertId,
        conversationId: Number(conversationId),
        senderId: Number(senderId),
        senderName: senderRow?.[0]?.full_name ?? '',
        message,
        readAt: null,
        createdAt: new Date().toISOString()
      };
    },

    async markConversationRead(conversationId, userId) {
      await pool.query(
        `UPDATE direct_messages SET read_at = NOW() WHERE conversation_id = ? AND sender_user_id != ? AND read_at IS NULL`,
        [conversationId, userId]
      );
      await pool.query(
        `UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND conversation_id = ? AND read_at IS NULL`,
        [userId, conversationId]
      );
    },

    async createPhoneVerificationSession(userId, phone, sessionId) {
      await pool.query('DELETE FROM phone_verification_sessions WHERE user_id = ?', [userId]);
      await pool.query(
        'INSERT INTO phone_verification_sessions (user_id, phone, session_id) VALUES (?, ?, ?)',
        [userId, phone, sessionId]
      );
    },

    async getPhoneVerificationSession(userId) {
      const [[row]] = await pool.query(
        `SELECT phone, session_id AS sessionId, created_at AS createdAt
         FROM phone_verification_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
        [userId]
      );
      return row || null;
    },

    async markPhoneVerified(userId, phone) {
      await pool.query('UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?', [phone, userId]);
      await pool.query('DELETE FROM phone_verification_sessions WHERE user_id = ?', [userId]);
    },

    async createImageReview({ type, targetId, submittedByUserId, imageUrl }) {
      await pool.query(
        `UPDATE image_reviews SET status = 'superseded' WHERE type = ? AND target_id = ? AND status = 'pending'`,
        [type, targetId]
      );
      const [result] = await pool.query(
        `INSERT INTO image_reviews (type, target_id, submitted_by_user_id, image_url) VALUES (?, ?, ?, ?)`,
        [type, targetId, submittedByUserId, imageUrl]
      );
      return result.insertId;
    },

    async getPendingImageReviewForTarget(type, targetId) {
      const [[row]] = await pool.query(
        `SELECT id, image_url AS imageUrl, status, created_at AS createdAt
         FROM image_reviews WHERE type = ? AND target_id = ? AND status = 'pending'
         ORDER BY created_at DESC LIMIT 1`,
        [type, targetId]
      );
      return row || null;
    },

    async getPendingImageReviews() {
      const [rows] = await pool.query(
        `SELECT ir.id, ir.type, ir.target_id AS targetId, ir.image_url AS imageUrl, ir.created_at AS createdAt,
          u.id AS submittedByUserId, u.full_name AS submittedByName, u.email AS submittedByEmail
         FROM image_reviews ir
         INNER JOIN users u ON u.id = ir.submitted_by_user_id
         WHERE ir.status = 'pending'
         ORDER BY ir.created_at ASC`
      );
      return rows;
    },

    async getImageReviewById(id) {
      const [[row]] = await pool.query(
        `SELECT id, type, target_id AS targetId, submitted_by_user_id AS submittedByUserId, image_url AS imageUrl, status
         FROM image_reviews WHERE id = ? LIMIT 1`,
        [id]
      );
      return row || null;
    },

    async approveImageReview(id, adminUserId) {
      const review = await this.getImageReviewById(id);
      if (!review || review.status !== 'pending') return null;
      await pool.query(
        `UPDATE image_reviews SET status = 'approved', reviewed_by_user_id = ?, reviewed_at = NOW() WHERE id = ?`,
        [adminUserId, id]
      );
      if (review.type === 'avatar') {
        await pool.query('UPDATE users SET avatar_url = ? WHERE id = ?', [review.imageUrl, review.targetId]);
      } else if (review.type === 'trip') {
        await pool.query('UPDATE trips SET custom_image_url = ? WHERE id = ?', [review.imageUrl, review.targetId]);
      }
      return review;
    },

    async rejectImageReview(id, adminUserId, reason) {
      const review = await this.getImageReviewById(id);
      if (!review || review.status !== 'pending') return null;
      await pool.query(
        `UPDATE image_reviews SET status = 'rejected', rejection_reason = ?, reviewed_by_user_id = ?, reviewed_at = NOW() WHERE id = ?`,
        [reason || null, adminUserId, id]
      );
      return review;
    },

    async getActiveTrackingSession(tripId) {
      const [[row]] = await pool.query(
        `SELECT id, trip_id AS tripId, host_user_id AS hostUserId, status,
                started_at AS startedAt, ended_at AS endedAt,
                pause_reason AS pauseReason, pause_started_at AS pauseStartedAt,
                pause_expected_minutes AS pauseExpectedMinutes,
                last_deviation_alert_at AS lastDeviationAlertAt
         FROM tracking_sessions
         WHERE trip_id = ? AND status IN ('active','paused')
         ORDER BY id DESC LIMIT 1`,
        [tripId]
      );
      return row || null;
    },

    async createTrackingSession(tripId, hostUserId) {
      const [result] = await pool.query(
        `INSERT INTO tracking_sessions (trip_id, host_user_id, status) VALUES (?, ?, 'active')`,
        [tripId, hostUserId]
      );
      return this.getTrackingSessionById(result.insertId);
    },

    async getTrackingSessionById(id) {
      const [[row]] = await pool.query(
        `SELECT id, trip_id AS tripId, host_user_id AS hostUserId, status,
                started_at AS startedAt, ended_at AS endedAt,
                pause_reason AS pauseReason, pause_started_at AS pauseStartedAt,
                pause_expected_minutes AS pauseExpectedMinutes,
                last_deviation_alert_at AS lastDeviationAlertAt
         FROM tracking_sessions WHERE id = ? LIMIT 1`,
        [id]
      );
      return row || null;
    },

    async setTrackingSessionStatus(id, status) {
      const endedAt = status === 'completed' || status === 'cancelled' ? 'NOW()' : 'NULL';
      await pool.query(`UPDATE tracking_sessions SET status = ?, ended_at = ${endedAt} WHERE id = ?`, [status, id]);
      return this.getTrackingSessionById(id);
    },

    async pauseTrackingSession(id, reason, expectedMinutes) {
      await pool.query(
        `UPDATE tracking_sessions
         SET status = 'paused', pause_reason = ?, pause_started_at = NOW(), pause_expected_minutes = ?
         WHERE id = ?`,
        [reason || null, expectedMinutes || null, id]
      );
      return this.getTrackingSessionById(id);
    },

    async resumeTrackingSession(id) {
      await pool.query(
        `UPDATE tracking_sessions
         SET status = 'active', pause_reason = NULL, pause_started_at = NULL, pause_expected_minutes = NULL
         WHERE id = ?`,
        [id]
      );
      return this.getTrackingSessionById(id);
    },

    async touchTrackingDeviationAlert(id) {
      await pool.query(`UPDATE tracking_sessions SET last_deviation_alert_at = NOW() WHERE id = ?`, [id]);
    },

    async endActiveTrackingSessionForTrip(tripId, status) {
      const session = await this.getActiveTrackingSession(tripId);
      if (!session) return null;
      return this.setTrackingSessionStatus(session.id, status);
    },

    async insertLocationPings(trackingSessionId, tripId, userId, role, points) {
      if (!points.length) return;
      const values = points.map((p) => [
        trackingSessionId, tripId, userId, role,
        p.latitude, p.longitude, p.speedKmh ?? null, p.heading ?? null, p.accuracyM ?? null,
        p.recordedAt ? new Date(p.recordedAt) : new Date()
      ]);
      await pool.query(
        `INSERT INTO location_pings
          (tracking_session_id, trip_id, user_id, role, latitude, longitude, speed_kmh, heading, accuracy_m, recorded_at)
         VALUES ?`,
        [values]
      );
    },

    async getLatestLocationPing(trackingSessionId, userId) {
      const [[row]] = await pool.query(
        `SELECT latitude, longitude, speed_kmh AS speedKmh, heading, accuracy_m AS accuracyM,
                recorded_at AS recordedAt
         FROM location_pings
         WHERE tracking_session_id = ? AND user_id = ?
         ORDER BY recorded_at DESC LIMIT 1`,
        [trackingSessionId, userId]
      );
      return row ? { ...row, latitude: Number(row.latitude), longitude: Number(row.longitude), speedKmh: row.speedKmh !== null ? Number(row.speedKmh) : null } : null;
    },

    async getRecentSpeeds(trackingSessionId, userId, limit = 5) {
      const [rows] = await pool.query(
        `SELECT speed_kmh AS speedKmh FROM location_pings
         WHERE tracking_session_id = ? AND user_id = ? AND speed_kmh IS NOT NULL
         ORDER BY recorded_at DESC LIMIT ?`,
        [trackingSessionId, userId, limit]
      );
      return rows.map((r) => Number(r.speedKmh));
    },

    async getLastPingBefore(trackingSessionId, userId, beforeTime) {
      const [[row]] = await pool.query(
        `SELECT latitude, longitude, recorded_at AS recordedAt
         FROM location_pings
         WHERE tracking_session_id = ? AND user_id = ? AND recorded_at <= ?
         ORDER BY recorded_at DESC LIMIT 1`,
        [trackingSessionId, userId, beforeTime]
      );
      return row ? { ...row, latitude: Number(row.latitude), longitude: Number(row.longitude) } : null;
    },

    pool,
  };
}
