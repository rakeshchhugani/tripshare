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
    create(userId) {
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, { userId, createdAt: Date.now() });
      return token;
    },
    resolve(token) {
      return token ? sessions.get(token) || null : null;
    },
    revoke(token) {
      sessions.delete(token);
    }
  };
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}
