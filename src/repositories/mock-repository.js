import crypto from 'node:crypto';
import { createMockStore } from '../data/mock-data.js';
import { hashPassword, sanitizeUser, verifyPassword } from '../utils/auth.js';

const store = createMockStore();
const resetTokens = new Map(); // tokenHash → { userId, expiresAt, used }
const emailVerifyTokens = new Map(); // tokenHash → { userId, expiresAt, used }

function enrichTrip(trip) {
  return {
    ...trip,
    requests: store.requests.filter((request) => request.tripId === trip.id),
    messages: store.messages.filter((message) => message.tripId === trip.id)
  };
}

export const mockRepository = {
  async getLandingStats() {
    return {
      openTrips: store.trips.filter((trip) => trip.status === 'open').length,
      activeHosts: new Set(store.trips.map((trip) => trip.hostId)).size,
      verifiedTravelers: store.users.filter((user) => user.verified).length
    };
  },

  async getCategories() {
    return store.categories;
  },

  async getTrips() {
    return store.trips.map((trip) => enrichTrip(trip));
  },

  async getFeaturedTrips() {
    return store.trips.slice(0, 3).map((trip) => enrichTrip(trip));
  },

  async getTripById(id) {
    const trip = store.trips.find((entry) => entry.id === Number(id));
    return trip ? enrichTrip(trip) : null;
  },

  async createTrip(payload) {
    const host = store.users.find((user) => user.id === Number(payload.hostUserId)) || store.users[0];
    const newTrip = {
      id: Date.now(),
      hostId: host.id,
      title: `${payload.origin} to ${payload.destination} Shared Trip`,
      origin: payload.origin,
      destination: payload.destination,
      departureDate: payload.departureDate,
      departureTime: payload.departureTime,
      seatsTotal: Number(payload.seatsTotal),
      seatsLeft: Number(payload.seatsTotal),
      estimatedSplit: Number(payload.estimatedSplit),
      vibe: payload.vibe,
      travelMode: payload.travelMode,
      status: 'open',
      description: payload.description,
      tags: payload.tags || [],
      meetingPoint: payload.meetingPoint,
      rules: payload.rules || [],
      host: { id: host.id, name: host.name, rating: host.rating, verified: host.verified },
      itinerary: payload.itinerary || []
    };

    store.trips.unshift(newTrip);
    return enrichTrip(newTrip);
  },

  async getHostDashboard(hostId) {
    const trips = store.trips.filter((trip) => trip.hostId === Number(hostId));
    return {
      host: store.users.find((user) => user.id === Number(hostId)) || null,
      stats: {
        tripsHosted: trips.length,
        pendingRequests: store.requests.filter((request) => request.status === 'pending' && trips.some((trip) => trip.id === request.tripId)).length,
        seatsLeft: trips.reduce((total, trip) => total + trip.seatsLeft, 0)
      },
      trips: trips.map((trip) => enrichTrip(trip))
    };
  },

  async getTripRequests(tripId) {
    return store.requests.filter((request) => request.tripId === Number(tripId));
  },

  async createJoinRequest(tripId, payload) {
    const traveler = store.users.find((user) => user.id === Number(payload.travelerId)) || store.users[2];
    const existing = store.requests.find(
      (r) => r.tripId === Number(tripId) && r.travelerId === traveler.id && r.status === 'withdrawn'
    );
    if (existing) {
      existing.status = 'pending';
      existing.intro = payload.intro;
      existing.pickupPreference = payload.pickupPreference;
      return existing;
    }
    const request = {
      id: Date.now(),
      tripId: Number(tripId),
      travelerId: traveler.id,
      travelerName: traveler.name,
      intro: payload.intro,
      pickupPreference: payload.pickupPreference,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    store.requests.push(request);
    return request;
  },

  async updateRequestStatus(requestId, status) {
    const request = store.requests.find((entry) => entry.id === Number(requestId));
    if (!request) return null;
    request.status = status;
    return request;
  },

  async updateTripStatus(tripId, status) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return null;
    trip.status = status;
    return enrichTrip(trip);
  },

  async updateProfile(userId, payload) {
    const user = store.users.find((u) => u.id === Number(userId));
    if (!user) return null;
    if (payload.name) user.name = payload.name;
    if (payload.phone !== undefined) user.phone = payload.phone;
    if (payload.city !== undefined) user.city = payload.city;
    if (payload.bio !== undefined) user.bio = payload.bio;
    return sanitizeUser(user);
  },

  async getTripExpenses(tripId) {
    return store.expenses.filter((expense) => expense.tripId === Number(tripId));
  },

  async addExpense(tripId, payload) {
    const expense = {
      id: Date.now(),
      tripId: Number(tripId),
      expenseType: payload.expenseType,
      amount: Number(payload.amount),
      notes: payload.notes || '',
      createdAt: new Date().toISOString()
    };
    store.expenses.push(expense);
    return expense;
  },

  async getTripMessages(tripId) {
    return store.messages.filter((message) => message.tripId === Number(tripId));
  },

  async createMessage(tripId, payload) {
    const sender = store.users.find((user) => user.id === Number(payload.senderId)) || store.users[0];
    const message = {
      id: Date.now(),
      tripId: Number(tripId),
      senderId: sender.id,
      senderName: sender.name,
      message: payload.message,
      createdAt: new Date().toISOString()
    };

    store.messages.push(message);
    return message;
  },

  async login(payload) {
    const user = store.users.find((entry) => entry.email === payload.email);
    if (!user || !verifyPassword(payload.password || '', user.passwordHash)) {
      return null;
    }
    return sanitizeUser(user);
  },

  async register(payload) {
    if (store.users.some((u) => u.email === payload.email)) {
      const err = new Error('This email address is already registered.');
      err.code = 'EMAIL_EXISTS';
      throw err;
    }
    const user = {
      id: Date.now(),
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      city: payload.city,
      role: payload.role || 'traveler',
      rating: 5,
      verified: false,
      emailVerified: false,
      bio: '',
      passwordHash: hashPassword(payload.password)
    };
    store.users.push(user);
    return sanitizeUser(user);
  },

  async getCurrentUser(userId) {
    return sanitizeUser(store.users.find((user) => user.id === Number(userId)) || null);
  },

  async createEmailVerificationToken(userId) {
    const user = store.users.find((u) => u.id === Number(userId));
    if (!user) return null;
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    for (const [hash, entry] of emailVerifyTokens) {
      if (entry.userId === user.id && !entry.used) emailVerifyTokens.delete(hash);
    }
    emailVerifyTokens.set(tokenHash, { userId: user.id, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), used: false });
    return { email: user.email, rawToken };
  },

  async verifyEmailToken(rawToken) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const entry = emailVerifyTokens.get(tokenHash);
    if (!entry || entry.used || entry.expiresAt < new Date()) return false;
    const user = store.users.find((u) => u.id === entry.userId);
    if (!user) return false;
    user.emailVerified = true;
    entry.used = true;
    return true;
  },

  async createPasswordResetToken(email) {
    const user = store.users.find((u) => u.email === email);
    if (!user) return null;
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    for (const [hash, entry] of resetTokens) {
      if (entry.userId === user.id && !entry.used) resetTokens.delete(hash);
    }
    resetTokens.set(tokenHash, { userId: user.id, expiresAt: new Date(Date.now() + 60 * 60 * 1000), used: false });
    return { email, rawToken };
  },

  async resetPasswordByToken(rawToken, newPassword) {
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const entry = resetTokens.get(tokenHash);
    if (!entry || entry.used || entry.expiresAt < new Date()) return false;
    const user = store.users.find((u) => u.id === entry.userId);
    if (!user) return false;
    user.passwordHash = hashPassword(newPassword);
    entry.used = true;
    return true;
  }
};
