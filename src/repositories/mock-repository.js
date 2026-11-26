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
    const reviews = store.reviews ?? [];
    return {
      openTrips:         store.trips.filter((trip) => trip.status === 'open').length,
      activeHosts:       new Set(store.trips.map((trip) => trip.hostId)).size,
      verifiedTravelers: store.users.filter((user) => user.verified).length,
      totalTrips:        store.trips.filter((t) => t.status !== 'draft').length,
      totalUsers:        store.users.length,
      avgRating:         reviews.length > 0
        ? Math.round(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length * 10) / 10
        : null,
      totalReviews:      reviews.length,
    };
  },

  async getPopularDestinations(limit = 6) {
    const counts = {};
    store.trips
      .filter(t => t.status === 'open')
      .forEach(t => { counts[t.destination] = (counts[t.destination] || 0) + 1; });
    return Object.entries(counts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([name, trips]) => ({ name, trips }));
  },

  async getCategories() {
    return store.categories;
  },

  async getTrips() {
    return store.trips.map((trip) => enrichTrip(trip));
  },

  async getUserRequestStatusMap(userId) {
    const map = {};
    for (const r of store.requests) {
      if (r.travelerId === Number(userId)) map[r.tripId] = r.status;
    }
    return map;
  },

  async getFeaturedTrips() {
    return store.trips.slice(0, 6).map((trip) => enrichTrip(trip));
  },

  async getWomenOnlyTrips(limit = 6) {
    return store.trips
      .filter(t => t.status === 'open' && t.genderPreference === 'women_only')
      .slice(0, limit)
      .map((trip) => enrichTrip(trip));
  },

  async getTripById(id) {
    const trip = store.trips.find((entry) => entry.id === Number(id));
    return trip ? enrichTrip(trip) : null;
  },

  async updateTripRoutePoints(id, routePoints) {
    const trip = store.trips.find((entry) => entry.id === Number(id));
    if (trip) trip.routePoints = routePoints;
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

  async getRequestById(requestId) {
    const request = store.requests.find((r) => r.id === Number(requestId));
    if (!request) return null;
    const trip = store.trips.find((t) => t.id === request.tripId);
    if (!trip) return null;
    const traveler = store.users.find((u) => u.id === request.travelerId);
    const host = store.users.find((u) => u.id === trip.hostId);
    return {
      id: request.id,
      tripId: request.tripId,
      travelerUserId: request.travelerId,
      hostUserId: trip.hostId,
      status: request.status,
      departureDate: trip.departureDate,
      tripTitle: trip.title,
      travelerName: traveler?.name ?? '',
      travelerEmail: traveler?.email ?? '',
      hostName: host?.name ?? '',
      hostEmail: host?.email ?? '',
    };
  },

  async getTripParticipantUserIds(tripId) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return [];
    const approvedTravelerIds = store.requests
      .filter((r) => r.tripId === Number(tripId) && r.status === 'approved')
      .map((r) => r.travelerId);
    return [trip.hostId, ...approvedTravelerIds];
  },

  async getUserTrips(userId) {
    const uid = Number(userId);
    const result = [];
    for (const trip of store.trips) {
      if (trip.hostId === uid) {
        const host = store.users.find((u) => u.id === trip.hostId);
        result.push({
          ...enrichTrip(trip),
          requestStatus: 'host',
          requestId: null,
          host: { id: trip.hostId, name: host?.name ?? '', rating: host?.rating ?? 5, verified: host?.verified ?? false }
        });
      } else {
        const req = store.requests.find((r) => r.tripId === trip.id && r.travelerId === uid);
        if (req) {
          const host = store.users.find((u) => u.id === trip.hostId);
          result.push({
            ...enrichTrip(trip),
            requestStatus: req.status,
            requestId: req.id,
            host: { id: trip.hostId, name: host?.name ?? '', rating: host?.rating ?? 5, verified: host?.verified ?? false }
          });
        }
      }
    }
    return result;
  },

  // Booking fee (mock mode keeps fees in memory; holds never expire)
  async hasPaidBookingFee(tripId, userId) {
    return (store.bookingFees ?? []).some((f) => f.tripId === Number(tripId) && f.userId === Number(userId) && f.status === 'paid');
  },

  async createBookingFeeOrder(tripId, userId, amount, provider) {
    store.bookingFees ??= [];
    const order = { id: store.bookingFees.length + 1, tripId: Number(tripId), userId: Number(userId), amount, status: 'created', provider, providerOrderId: null, providerPaymentId: null };
    store.bookingFees.push(order);
    return order;
  },

  async getBookingFeeOrder(id) {
    return (store.bookingFees ?? []).find((f) => f.id === Number(id)) || null;
  },

  async markBookingFeePaid(id, providerPaymentId) {
    const order = (store.bookingFees ?? []).find((f) => f.id === Number(id) && f.status === 'created');
    if (!order) return false;
    order.status = 'paid';
    order.providerPaymentId = providerPaymentId;
    return true;
  },

  async refundBookingFees(tripId, userId = null) {
    const paid = (store.bookingFees ?? []).filter((f) => f.tripId === Number(tripId) && f.status === 'paid' && (userId == null || f.userId === Number(userId)));
    paid.forEach((f) => { f.status = 'refunded'; });
    return paid.map((f) => f.userId);
  },

  async getRequestForTripUser(tripId, userId) {
    const r = store.requests.find((entry) => entry.tripId === Number(tripId) && entry.travelerId === Number(userId));
    return r ? { id: r.id, status: r.status } : null;
  },

  async getOverdueBookingHolds() {
    return [];
  },

  async claimBookingHoldsNeedingReminder() {
    return [];
  },

  async canMessageWithoutFee() {
    return true;
  },

  async updateRequestStatus(requestId, status, { paymentDueMinutes = null } = {}) {
    const request = store.requests.find((entry) => entry.id === Number(requestId));
    if (!request) return null;
    request.status = status;
    request.paymentDueAt = status === 'awaiting_payment' ? new Date(Date.now() + paymentDueMinutes * 60000).toISOString() : null;
    // Keep seatsLeft in sync with approved count, matching MySQL behaviour
    const trip = store.trips.find((t) => t.id === request.tripId);
    if (trip) {
      const approvedCount = store.requests.filter((r) => r.tripId === trip.id && (r.status === 'approved' || r.status === 'awaiting_payment')).length;
      trip.seatsLeft = trip.seatsTotal - approvedCount;
    }
    return request;
  },

  async updateTrip(tripId, payload) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return null;
    const updatable = [
      'title', 'origin', 'destination', 'departureDate', 'departureTime',
      'seatsTotal', 'estimatedSplit', 'vibe', 'travelMode', 'description',
      'meetingPoint', 'genderPreference', 'tags', 'rules', 'itinerary'
    ];
    for (const key of updatable) {
      if (payload[key] !== undefined) trip[key] = payload[key];
    }
    // Auto-update title when origin/destination change but title wasn't explicitly set
    if (payload.title === undefined && (payload.origin !== undefined || payload.destination !== undefined)) {
      trip.title = `${trip.origin} to ${trip.destination} Shared Trip`;
    }
    if (payload.origin !== undefined || payload.destination !== undefined || payload.meetingPoint !== undefined || payload.itinerary !== undefined) {
      trip.routePoints = null;
    }
    return enrichTrip(trip);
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
    if (payload.role) user.role = payload.role;
    if (payload.gender !== undefined && !user.gender) user.gender = payload.gender || null;
    return sanitizeUser(user);
  },

  hydrateExpense(expense) {
    const payer = store.users.find((u) => u.id === Number(expense.paidBy));
    return {
      ...expense,
      paidByName: payer?.name ?? 'Unknown',
      paidByAvatarUrl: payer?.avatarUrl ?? null,
      shares: (expense.shares || []).map((s) => {
        const user = store.users.find((u) => u.id === Number(s.userId));
        return { ...s, userName: user?.name ?? 'Unknown', userAvatarUrl: user?.avatarUrl ?? null };
      })
    };
  },

  async getTripExpenses(tripId) {
    return store.expenses
      .filter((expense) => expense.tripId === Number(tripId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((e) => this.hydrateExpense(e));
  },

  async getExpenseById(expenseId) {
    const expense = store.expenses.find((e) => e.id === Number(expenseId));
    return expense ? { ...expense } : null;
  },

  async addExpense(tripId, payload) {
    const expense = {
      id: Date.now(),
      tripId: Number(tripId),
      expenseType: payload.expenseType,
      amount: Number(payload.amount),
      notes: payload.notes || '',
      paidBy: Number(payload.paidBy),
      createdAt: new Date().toISOString(),
      shares: (payload.shares || []).map((s) => ({
        userId: Number(s.userId), amount: Number(s.amount),
        status: Number(s.userId) === Number(payload.paidBy) ? 'self' : 'pending'
      }))
    };
    store.expenses.push(expense);
    return this.hydrateExpense(expense);
  },

  async updateExpense(expenseId, payload) {
    const expense = store.expenses.find((e) => e.id === Number(expenseId));
    if (!expense) return null;
    expense.expenseType = payload.expenseType;
    expense.amount = Number(payload.amount);
    expense.notes = payload.notes || '';
    expense.paidBy = Number(payload.paidBy);
    expense.shares = (payload.shares || []).map((s) => ({
      userId: Number(s.userId), amount: Number(s.amount),
      status: Number(s.userId) === Number(payload.paidBy) ? 'self' : 'pending'
    }));
    return this.hydrateExpense(expense);
  },

  async deleteExpense(expenseId) {
    const idx = store.expenses.findIndex((e) => e.id === Number(expenseId));
    if (idx !== -1) store.expenses.splice(idx, 1);
  },

  async markSharePaid(expenseId, userId) {
    const expense = store.expenses.find((e) => e.id === Number(expenseId));
    const share = expense?.shares.find((s) => s.userId === Number(userId) && s.status === 'pending');
    if (share) share.status = 'pending_confirmation';
    return expense ? this.hydrateExpense(expense) : null;
  },

  async confirmShareReceived(expenseId, userId) {
    const expense = store.expenses.find((e) => e.id === Number(expenseId));
    const share = expense?.shares.find((s) => s.userId === Number(userId) && s.status === 'pending_confirmation');
    if (share) share.status = 'settled';
    return expense ? this.hydrateExpense(expense) : null;
  },

  async disputeShare(expenseId, userId) {
    const expense = store.expenses.find((e) => e.id === Number(expenseId));
    const share = expense?.shares.find((s) => s.userId === Number(userId) && ['pending', 'pending_confirmation'].includes(s.status));
    if (share) share.status = 'disputed';
    return expense ? this.hydrateExpense(expense) : null;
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

  async getTripCancelContacts(tripId) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return [];
    return store.requests
      .filter((r) => r.tripId === Number(tripId) && r.status === 'approved')
      .map((r) => {
        const user = store.users.find((u) => u.id === r.travelerId);
        return { email: user?.email ?? '', name: user?.name ?? '', title: trip.title, origin: trip.origin, destination: trip.destination, departureDate: trip.departureDate };
      });
  },

  async getTripHostContact(tripId) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return null;
    const host = store.users.find((u) => u.id === trip.hostId);
    if (!host) return null;
    return { hostUserId: host.id, hostEmail: host.email, hostName: host.name, tripTitle: trip.title };
  },

  async getTripCallContacts(tripId, excludeUserId) {
    const trip = store.trips.find((t) => t.id === Number(tripId));
    if (!trip) return [];
    const host = store.users.find((u) => u.id === trip.hostId);
    const approvedTravelers = store.requests
      .filter((r) => r.tripId === Number(tripId) && r.status === 'approved')
      .map((r) => store.users.find((u) => u.id === r.travelerId))
      .filter(Boolean);
    const contacts = [
      ...(host ? [{ ...host, isHost: true }] : []),
      ...approvedTravelers.map((u) => ({ ...u, isHost: false })),
    ];
    return contacts
      .filter((u) => u.id !== Number(excludeUserId) && u.phone)
      .map((u) => ({ id: u.id, name: u.name, phone: u.phone, avatarUrl: u.avatarUrl || null, isHost: u.isHost }));
  },

  async getTopHosts(limit = 6) {
    return store.users
      .filter(u => u.verified && u.rating >= 4.0)
      .slice(0, limit)
      .map((u, i) => ({
        id: u.id,
        name: u.name,
        rating: u.rating,
        verified: u.verified,
        city: u.city || null,
        bio: u.bio || null,
        memberSince: '2024-01',
        tripsHosted: 3 + i,
        tripsCompleted: 2 + i,
        tripsTravelled: 1 + i,
        reviewCount: 5 + i * 2,
      }));
  },

  async getFeaturedHosts(limit = 6) {
    const hostIds = new Set(store.trips.filter(t => t.status !== 'draft').map(t => t.hostId));
    return store.users
      .filter(u => hostIds.has(u.id))
      .slice(0, limit)
      .map((u, i) => ({
        id: u.id,
        name: u.name,
        rating: u.rating,
        verified: u.verified,
        avatarUrl: u.avatarUrl || null,
        city: u.city || null,
        bio: u.bio || null,
        memberSince: '2024-01',
        tripsHosted: 3 + i,
        tripsCompleted: 2 + i,
        tripsTravelled: 1 + i,
        reviewCount: 5 + i * 2,
      }));
  },

  async getCommunityAvatars(limit = 5) {
    return store.users.slice(0, limit).map(u => ({ id: u.id, name: u.name, avatarUrl: u.avatarUrl || null }));
  },

  async getLandingReviews(limit = 8) {
    return (store.reviews ?? [])
      .filter(r => r.comment && r.comment.trim())
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map(r => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        reviewerName: store.users.find(u => u.id === r.reviewerUserId)?.name ?? 'Traveler',
        destination: store.trips.find(t => t.id === r.tripId)?.destination ?? '',
      }));
  },

  async getTripReviews(tripId) {
    return store.reviews.filter((r) => r.tripId === Number(tripId));
  },

  async submitReview(tripId, reviewerUserId, revieweeUserId, rating, comment) {
    if (Number(reviewerUserId) === Number(revieweeUserId)) {
      throw Object.assign(new Error('Cannot review yourself'), { code: 'SELF_REVIEW' });
    }
    const duplicate = store.reviews.find(
      (r) => r.tripId === Number(tripId) && r.reviewerUserId === Number(reviewerUserId) && r.revieweeUserId === Number(revieweeUserId)
    );
    if (duplicate) {
      const err = new Error('Already reviewed'); err.errno = 1062; throw err;
    }
    const reviewer = store.users.find((u) => u.id === Number(reviewerUserId));
    const reviewee = store.users.find((u) => u.id === Number(revieweeUserId));
    const trip = store.trips.find((t) => t.id === Number(tripId));
    const review = {
      id: Date.now(),
      tripId: Number(tripId),
      tripTitle: trip?.title ?? '',
      reviewerUserId: Number(reviewerUserId),
      reviewerName: reviewer?.name ?? '',
      revieweeUserId: Number(revieweeUserId),
      revieweeName: reviewee?.name ?? '',
      rating: Number(rating),
      comment: comment || null,
      createdAt: new Date().toISOString()
    };
    store.reviews.push(review);
    return { id: review.id };
  },

  async getUserById(userId) {
    const user = store.users.find((u) => u.id === Number(userId));
    if (!user) return null;
    const reviewCount = store.reviews.filter((r) => r.revieweeUserId === Number(userId)).length;
    const { passwordHash, emailVerified, ...pub } = user;
    return { ...pub, reviewCount };
  },

  async getUserReviews(userId) {
    return store.reviews
      .filter((r) => r.revieweeUserId === Number(userId))
      .map(({ revieweeUserId, revieweeName, ...rest }) => rest);
  },

  async submitContactMessage(_payload) {
    // No-op in mock — no database or email in demo mode
    return { id: Date.now() };
  },

  async saveFcmToken(_userId, _token) {
    // No-op in mock
  },

  async getFcmTokensForUsers(_userIds) {
    return [];
  },

  async deleteFcmTokens(_tokens) {
    // No-op in mock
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

  async loginWithGoogle({ sub, email, emailVerified, name }) {
    let user = store.users.find((u) => u.googleSub === sub)
      || (emailVerified ? store.users.find((u) => u.email === email) : null);
    let created = false;
    if (user) {
      user.googleSub = sub;
      user.emailVerified = true;
    } else {
      if (!emailVerified) {
        const err = new Error('Your Google email address is not verified.');
        err.code = 'GOOGLE_EMAIL_UNVERIFIED';
        throw err;
      }
      user = { id: Date.now(), name: name || email.split('@')[0], email, phone: null, city: null, role: 'traveler', gender: null, rating: 5, verified: false, emailVerified: true, bio: '', googleSub: sub, passwordHash: null };
      store.users.push(user);
      created = true;
    }
    const { googleSub, ...rest } = user;
    return { user: sanitizeUser(rest), created };
  },

  async completeProfile(userId, { phone, city, gender, role }) {
    const user = store.users.find((u) => u.id === Number(userId));
    if (!user) return null;
    user.phone = user.phone || phone;
    user.city = city;
    user.gender = user.gender || gender;
    if (role) user.role = role;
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
