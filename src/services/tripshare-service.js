import { buildRoutePlaces, geocodeRoutePoints } from '../utils/geocode.js';

export function createTripshareService(repository) {
  return {
    getLandingData() {
      return Promise.all([
        repository.getLandingStats(),
        repository.getFeaturedTrips(),
        repository.getCategories(),
        repository.getPopularDestinations(),
        repository.getLandingReviews(),
        repository.getCommunityAvatars(),
        repository.getWomenOnlyTrips(),
        repository.getFeaturedHosts(),
      ]).then(([stats, featuredTrips, categories, destinations, reviews, communityAvatars, womenOnlyTrips, featuredHosts]) => ({
        stats,
        featuredTrips,
        categories,
        destinations,
        reviews,
        communityAvatars,
        womenOnlyTrips,
        featuredHosts,
      }));
    },

    getTrips() {
      return repository.getTrips();
    },

    // For the standalone "hosts directory" page — same criteria as the landing page's
    // small preview, just with a much higher limit.
    getHostsDirectory() {
      return repository.getFeaturedHosts(200);
    },

    getUserRequestStatusMap(userId) {
      return repository.getUserRequestStatusMap(userId);
    },

    getTripById(id) {
      return repository.getTripById(id);
    },

    // Used only by the trip-detail view route — lazily geocodes and caches
    // route points on first view so other trip actions (edit, approve, expenses,
    // etc.) that also call getTripById aren't slowed down by Nominatim calls.
    async getTripDetail(id) {
      const trip = await repository.getTripById(id);
      if (!trip) return trip;
      if (!trip.routePoints || !trip.routePoints.length) {
        const places = buildRoutePlaces(trip);
        if (places.length > 1) {
          try {
            const routePoints = await geocodeRoutePoints(places);
            if (routePoints.length > 1) {
              trip.routePoints = routePoints;
              repository.updateTripRoutePoints(id, routePoints).catch(err => console.error('[route] failed to cache route points:', err.message));
            }
          } catch (err) {
            console.error('[route] geocoding failed:', err.message);
          }
        }
      }
      return trip;
    },

    createTrip(payload) {
      return repository.createTrip(payload);
    },

    getHostDashboard(hostId) {
      return repository.getHostDashboard(hostId);
    },

    getTripRequests(tripId) {
      return repository.getTripRequests(tripId);
    },

    createJoinRequest(tripId, payload) {
      return repository.createJoinRequest(tripId, payload);
    },

    updateRequestStatus(requestId, status, options) {
      return repository.updateRequestStatus(requestId, status, options);
    },

    updateTripStatus(tripId, status) {
      return repository.updateTripStatus(tripId, status);
    },

    updateProfile(userId, payload) {
      return repository.updateProfile(userId, payload);
    },

    getTripExpenses(tripId) {
      return repository.getTripExpenses(tripId);
    },

    getExpenseById(expenseId) {
      return repository.getExpenseById(expenseId);
    },

    addExpense(tripId, payload) {
      return repository.addExpense(tripId, payload);
    },

    updateExpense(expenseId, payload) {
      return repository.updateExpense(expenseId, payload);
    },

    deleteExpense(expenseId) {
      return repository.deleteExpense(expenseId);
    },

    markSharePaid(expenseId, userId) {
      return repository.markSharePaid(expenseId, userId);
    },

    confirmShareReceived(expenseId, userId) {
      return repository.confirmShareReceived(expenseId, userId);
    },

    disputeShare(expenseId, userId) {
      return repository.disputeShare(expenseId, userId);
    },

    getTripMessages(tripId) {
      return repository.getTripMessages(tripId);
    },

    createMessage(tripId, payload) {
      return repository.createMessage(tripId, payload);
    },

    login(payload) {
      return repository.login(payload);
    },

    register(payload) {
      return repository.register(payload);
    },

    loginWithGoogle(profile) {
      return repository.loginWithGoogle(profile);
    },

    completeProfile(userId, payload) {
      return repository.completeProfile(userId, payload);
    },

    getCurrentUser(userId) {
      return repository.getCurrentUser(userId);
    },

    updateTrip(tripId, payload) {
      return repository.updateTrip(tripId, payload);
    },

    getUserTrips(userId) {
      return repository.getUserTrips(userId);
    },

    submitContactMessage(payload) {
      return repository.submitContactMessage(payload);
    },

    getTripReviews(tripId) {
      return repository.getTripReviews(tripId);
    },

    submitReview(tripId, reviewerUserId, revieweeUserId, rating, comment) {
      return repository.submitReview(tripId, reviewerUserId, revieweeUserId, rating, comment);
    },

    getUserById(userId) {
      return repository.getUserById(userId);
    },

    getUserReviews(userId) {
      return repository.getUserReviews(userId);
    },

    getRequestById(requestId) {
      return repository.getRequestById(requestId);
    },

    getTripCancelContacts(tripId) {
      return repository.getTripCancelContacts(tripId);
    },

    getTripHostContact(tripId) {
      return repository.getTripHostContact(tripId);
    },

    saveFcmToken(userId, token) {
      return repository.saveFcmToken(userId, token);
    },

    getFcmTokensForUsers(userIds) {
      return repository.getFcmTokensForUsers(userIds);
    },

    deleteFcmTokens(tokens) {
      return repository.deleteFcmTokens(tokens);
    },

    getTripParticipantUserIds(tripId) {
      return repository.getTripParticipantUserIds(tripId);
    },

    getTripParticipantContacts(tripId) {
      return repository.getTripParticipantContacts(tripId);
    },

    getTripCallContacts(tripId, userId) {
      return repository.getTripCallContacts(tripId, userId);
    },

    getTripsNeeding24hReminder() {
      return repository.getTripsNeeding24hReminder();
    },

    getTripsNeedingShortReminder() {
      return repository.getTripsNeedingShortReminder();
    },

    markReminderSent(tripId, kind) {
      return repository.markReminderSent(tripId, kind);
    },

    blockUser(blockerUserId, blockedUserId) {
      return repository.blockUser(blockerUserId, blockedUserId);
    },

    unblockUser(blockerUserId, blockedUserId) {
      return repository.unblockUser(blockerUserId, blockedUserId);
    },

    isBlockedEitherWay(userIdA, userIdB) {
      return repository.isBlockedEitherWay(userIdA, userIdB);
    },

    getBlockPairIds(userId) {
      return repository.getBlockPairIds(userId);
    },

    getMyBlockedUsers(userId) {
      return repository.getMyBlockedUsers(userId);
    },

    createReport(payload) {
      return repository.createReport(payload);
    },

    createSosEvent(payload) {
      return repository.createSosEvent(payload);
    },

    createEmailVerificationToken(userId) {
      return repository.createEmailVerificationToken(userId);
    },

    verifyEmailToken(rawToken) {
      return repository.verifyEmailToken(rawToken);
    },

    createPasswordResetToken(email) {
      return repository.createPasswordResetToken(email);
    },

    resetPasswordByToken(rawToken, newPassword) {
      return repository.resetPasswordByToken(rawToken, newPassword);
    },

    getPublicUserTrips(userId) {
      return repository.getPublicUserTrips(userId);
    },

    getSavedTrips(userId) {
      return repository.getSavedTrips(userId);
    },

    saveTrip(userId, tripId) {
      return repository.saveTrip(userId, tripId);
    },

    unsaveTrip(userId, tripId) {
      return repository.unsaveTrip(userId, tripId);
    },

    isTripSaved(userId, tripId) {
      return repository.isTripSaved(userId, tripId);
    },

    createNotification(userId, type, title, body, tripId = null, conversationId = null) {
      return repository.createNotification(userId, type, title, body, tripId, conversationId);
    },

    getNotifications(userId) {
      return repository.getNotifications(userId);
    },

    getUnreadCount(userId) {
      return repository.getUnreadCount(userId);
    },

    markAllNotificationsRead(userId) {
      return repository.markAllNotificationsRead(userId);
    },

    findOrCreateConversation(userAId, userBId, tripId) {
      return repository.findOrCreateConversation(userAId, userBId, tripId);
    },

    getConversationById(conversationId) {
      return repository.getConversationById(conversationId);
    },

    getUserConversations(userId) {
      return repository.getUserConversations(userId);
    },

    getMyTripChats(userId) {
      return repository.getMyTripChats(userId);
    },

    deleteAccount(userId) {
      return repository.deleteAccount(userId);
    },

    getConversationMessages(conversationId) {
      return repository.getConversationMessages(conversationId);
    },

    createDirectMessage(conversationId, senderId, message) {
      return repository.createDirectMessage(conversationId, senderId, message);
    },

    markConversationRead(conversationId, userId) {
      return repository.markConversationRead(conversationId, userId);
    },

    createPhoneVerificationSession(userId, phone, sessionId) {
      return repository.createPhoneVerificationSession(userId, phone, sessionId);
    },

    getPhoneVerificationSession(userId) {
      return repository.getPhoneVerificationSession(userId);
    },

    markPhoneVerified(userId, phone) {
      return repository.markPhoneVerified(userId, phone);
    },

    createImageReview(payload) {
      return repository.createImageReview(payload);
    },

    getPendingImageReviewForTarget(type, targetId) {
      return repository.getPendingImageReviewForTarget(type, targetId);
    },

    getPendingImageReviews() {
      return repository.getPendingImageReviews();
    },

    getImageReviewById(id) {
      return repository.getImageReviewById(id);
    },

    approveImageReview(id, adminUserId) {
      return repository.approveImageReview(id, adminUserId);
    },

    rejectImageReview(id, adminUserId, reason) {
      return repository.rejectImageReview(id, adminUserId, reason);
    },

    getTripsPastGraceAwaitingAction() {
      return repository.getTripsPastGraceAwaitingAction();
    },

    expireTripNoParticipants(tripId) {
      return repository.expireTripNoParticipants(tripId);
    },

    kickoffVerification(tripId) {
      return repository.kickoffVerification(tripId);
    },

    getTripsNeedingVerificationRecompute() {
      return repository.getTripsNeedingVerificationRecompute();
    },

    getVerificationContext(tripId) {
      return repository.getVerificationContext(tripId);
    },

    submitArrivalConfirmation(tripId, userId, response) {
      return repository.submitArrivalConfirmation(tripId, userId, response);
    },

    getArrivalConfirmations(tripId) {
      return repository.getArrivalConfirmations(tripId);
    },

    markVerificationVerdict(tripId, outcome, status) {
      return repository.markVerificationVerdict(tripId, outcome, status);
    },

    clearVerification(tripId) {
      return repository.clearVerification(tripId);
    },

    setOutcome(tripId, outcome) {
      return repository.setOutcome(tripId, outcome);
    },

    submitNoShowReason(tripId, hostUserId, reason, details) {
      return repository.submitNoShowReason(tripId, hostUserId, reason, details);
    },

    getTripsForCompletionPrompt() {
      return repository.getTripsForCompletionPrompt();
    },

    markCompletionPromptSent(tripId) {
      return repository.markCompletionPromptSent(tripId);
    },

    getTripsForAutoComplete() {
      return repository.getTripsForAutoComplete();
    },

    autoCompleteTrip(tripId) {
      return repository.autoCompleteTrip(tripId);
    },

    getHostReliability(hostUserId) {
      return repository.getHostReliability(hostUserId);
    },
  };
}
