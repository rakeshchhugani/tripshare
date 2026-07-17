import crypto from 'node:crypto';

export function hashPassword(password) {
  const salt = crypto.randomBytes(8).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, passwordHash) {
  if (!passwordHash || !passwordHash.includes(':')) return false;
  const [salt, stored] = passwordHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(derived, 'hex'));
}

export function createSessionStore() {
  const sessions = new Map();

  return {
    async create(userId) {
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, { userId, createdAt: Date.now() });
      return token;
    },
    async resolve(token) {
      return token ? sessions.get(token) || null : null;
    },
    async revoke(token) {
      sessions.delete(token);
    },
    async revokeAll(userId) {
      for (const [token, session] of sessions.entries()) {
        if (session.userId === userId) sessions.delete(token);
      }
    }
  };
}

export function createDbSessionStore(pool) {
  const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

  pool.query(`CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(48) PRIMARY KEY,
    user_id INT NOT NULL,
    created_at BIGINT NOT NULL
  )`).catch(console.error);

  return {
    async create(userId) {
      const token = crypto.randomBytes(24).toString('hex');
      await pool.query(
        'INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)',
        [token, userId, Date.now()]
      );
      return token;
    },
    async resolve(token) {
      if (!token) return null;
      const [[row]] = await pool.query(
        'SELECT user_id AS userId, created_at AS createdAt FROM sessions WHERE token = ?',
        [token]
      );
      if (!row) return null;
      if (Date.now() - row.createdAt > TTL_MS) {
        await pool.query('DELETE FROM sessions WHERE token = ?', [token]);
        return null;
      }
      return row;
    },
    async revoke(token) {
      await pool.query('DELETE FROM sessions WHERE token = ?', [token]);
    },
    async revokeAll(userId) {
      await pool.query('DELETE FROM sessions WHERE user_id = ?', [userId]);
    }
  };
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}
