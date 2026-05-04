import mysql from 'mysql2/promise';

const pool = await mysql.createPool({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  database: process.env.MYSQL_DATABASE || 'tripshare',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  waitForConnections: true,
});

const conn = await pool.getConnection();
try {
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');

  const tables = [
    'trip_messages',
    'trip_expenses',
    'trip_members',
    'trip_requests',
    'password_reset_tokens',
    'email_verification_tokens',
    'trips',
    'users',
  ];

  for (const t of tables) {
    await conn.query(`TRUNCATE TABLE \`${t}\``);
    console.log(`  ✓ truncated ${t}`);
  }

  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  console.log('\nRe-seeding demo data…');

  await conn.query(`
    INSERT INTO users (id, full_name, email, password_hash, phone, city, role, gender, bio, rating, is_verified, email_verified)
    VALUES
      (1, 'Aarav Sharma',  'aarav@tripshare.app',  'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9876543210', 'Delhi',     'host',     'male',   'Weekend road trip host who likes scenic breakfast stops.',         4.80, 1, 1),
      (2, 'Sara Khan',     'sara@tripshare.app',   'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9988776655', 'Bangalore', 'both',     'female', 'Careful planner with a focus on comfort and safety.',              4.90, 1, 1),
      (3, 'Rohan Patel',   'rohan@tripshare.app',  'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9123456789', 'Pune',      'traveler', 'male',   'Budget traveler who likes shared weekend escapes.',                4.60, 1, 1),
      (4, 'Meera Das',     'meera@tripshare.app',  'tripdemo1:1e140374a3fe3d5c6c694ea16c6005d7e3e868b1c12acb1c8331c65183d17788a86c99510fbd9336c29db8607b8490c18ba75558439fcd56e313343e3689608c', '+91 9234567810', 'Delhi',     'traveler', 'female', 'Nature lover and light packer.',                                   4.70, 1, 1)
  `);
  console.log('  ✓ users');

  await conn.query(`
    INSERT INTO trips (id, host_user_id, title, origin, destination, departure_date, departure_time, seats_total, seats_left, estimated_split, vibe, travel_mode, description, meeting_point, status, gender_preference)
    VALUES
      (101, 1, 'Delhi to Rishikesh Sunrise Ride',   'Delhi',     'Rishikesh', '2026-05-08', '05:30:00', 4, 3, 1450.00, 'Chill',    'Car', 'Leaving early to avoid traffic with a breakfast stop near Meerut.', 'Akshardham Metro parking', 'open', 'mix'),
      (102, 2, 'Bangalore to Coorg Coffee Trail',   'Bangalore', 'Coorg',     '2026-05-09', '06:00:00', 4, 3, 1250.00, 'Scenic',   'Car', 'Relaxed route with coffee stops and a lunch halt in Kushalnagar.',  'Hebbal flyover service road', 'open', 'mix'),
      (103, 2, 'Pune to Goa Long Weekend',          'Pune',      'Goa',       '2026-05-14', '19:30:00', 5, 4, 2100.00, 'Flexible', 'SUV', 'Night drive with one dinner halt and a slower South Goa stay.',     'Wakad bridge pickup lane', 'open', 'mix')
  `);
  console.log('  ✓ trips');

  console.log('\nDone. Database is clean with fresh demo data.');
} finally {
  conn.release();
  await pool.end();
}
