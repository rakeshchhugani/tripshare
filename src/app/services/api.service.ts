import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppNotification, ArrivalConfirmationStatus, AuthResponse, CallContact, ChatMessage, Conversation, DirectMessage, HostReliability, ImageReview, JoinRequest, LandingData, PublicUser, Review, TopHost, Trip, TrackingPosition, TrackingSession, TripChatSummary, TripExpense, User, UserReview } from '../models';
import { environment } from '../../environments/environment';

export const mediaBaseUrl = environment.apiUrl.replace(/\/api$/, '');

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  getLanding(): Observable<LandingData> {
    return this.http.get<LandingData>(`${this.baseUrl}/landing`);
  }

  getHostsDirectory(): Observable<TopHost[]> {
    return this.http.get<TopHost[]>(`${this.baseUrl}/hosts`);
  }

  getTrips(): Observable<Trip[]> {
    return this.http.get<Trip[]>(`${this.baseUrl}/trips`);
  }

  getTrip(id: string): Observable<Trip> {
    return this.http.get<Trip>(`${this.baseUrl}/trips/${id}`);
  }

  createTrip(payload: Record<string, unknown>): Observable<Trip> {
    return this.http.post<Trip>(`${this.baseUrl}/trips`, payload);
  }

  getTripRequests(tripId: string): Observable<JoinRequest[]> {
    return this.http.get<JoinRequest[]>(`${this.baseUrl}/trips/${tripId}/requests`);
  }

  createJoinRequest(tripId: string, payload: Record<string, unknown>): Observable<JoinRequest> {
    return this.http.post<JoinRequest>(`${this.baseUrl}/trips/${tripId}/requests`, payload);
  }

  updateRequestStatus(requestId: number, status: string): Observable<JoinRequest> {
    return this.http.patch<JoinRequest>(`${this.baseUrl}/requests/${requestId}`, { status });
  }

  getTripExpenses(tripId: string): Observable<TripExpense[]> {
    return this.http.get<TripExpense[]>(`${this.baseUrl}/trips/${tripId}/expenses`);
  }

  getTripCallContacts(tripId: string): Observable<CallContact[]> {
    return this.http.get<CallContact[]>(`${this.baseUrl}/trips/${tripId}/call-contacts`);
  }

  addExpense(tripId: string, payload: Record<string, unknown>): Observable<TripExpense> {
    return this.http.post<TripExpense>(`${this.baseUrl}/trips/${tripId}/expenses`, payload);
  }

  updateExpense(tripId: string, expenseId: number, payload: Record<string, unknown>): Observable<TripExpense> {
    return this.http.put<TripExpense>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}`, payload);
  }

  deleteExpense(tripId: string, expenseId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}`);
  }

  markExpenseSharePaid(tripId: string, expenseId: number): Observable<TripExpense> {
    return this.http.post<TripExpense>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}/pay`, {});
  }

  confirmExpenseShareReceived(tripId: string, expenseId: number, debtorUserId: number): Observable<TripExpense> {
    return this.http.post<TripExpense>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}/confirm`, { debtorUserId });
  }

  disputeExpenseShare(tripId: string, expenseId: number): Observable<TripExpense> {
    return this.http.post<TripExpense>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}/dispute`, {});
  }

  remindExpenseBalance(tripId: string, userId: number): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/trips/${tripId}/remind/${userId}`, {});
  }

  getMessages(tripId: string): Observable<ChatMessage[]> {
    return this.http.get<ChatMessage[]>(`${this.baseUrl}/trips/${tripId}/messages`);
  }

  sendMessage(tripId: string, payload: Record<string, unknown>): Observable<ChatMessage> {
    return this.http.post<ChatMessage>(`${this.baseUrl}/trips/${tripId}/messages`, payload);
  }

  login(payload: Record<string, unknown>): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/login`, payload);
  }

  register(payload: Record<string, unknown>): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/register`, payload);
  }

  getAppConfig(): Observable<{ bookingFee: number; paymentProvider: string }> {
    return this.http.get<{ bookingFee: number; paymentProvider: string }>(`${this.baseUrl}/config`);
  }

  createBookingFeeOrder(tripId: number | string): Observable<{ orderId: number; amount: number; provider: string }> {
    return this.http.post<{ orderId: number; amount: number; provider: string }>(`${this.baseUrl}/trips/${tripId}/booking-fee/order`, {});
  }

  mockPayBookingFee(orderId: number): Observable<{ paid: boolean; confirmedSeat: boolean }> {
    return this.http.post<{ paid: boolean; confirmedSeat: boolean }>(`${this.baseUrl}/booking-fee/orders/${orderId}/mock-pay`, {});
  }

  loginWithGoogle(idToken: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/google`, { idToken });
  }

  completeProfile(payload: { phone: string; city: string; gender?: string; role?: string }): Observable<User> {
    return this.http.post<User>(`${this.baseUrl}/me/complete-profile`, payload);
  }

  logout(): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/auth/logout`, {});
  }

  me(): Observable<User> {
    return this.http.get<User>(`${this.baseUrl}/me`);
  }

  updateProfile(payload: Record<string, unknown>): Observable<User> {
    return this.http.patch<User>(`${this.baseUrl}/me`, payload);
  }

  deleteAccount(): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`${this.baseUrl}/me`);
  }

  updateTripStatus(tripId: number, status: string): Observable<Trip> {
    return this.http.patch<Trip>(`${this.baseUrl}/trips/${tripId}/status`, { status });
  }

  updateTrip(tripId: string | number, payload: Record<string, unknown>): Observable<Trip> {
    return this.http.patch<Trip>(`${this.baseUrl}/trips/${tripId}`, payload);
  }

  submitArrivalConfirmation(tripId: number | string, response: 'arrived' | 'no_show'): Observable<{ verificationState: string; outcome: string | null; myResponse: string }> {
    return this.http.post<{ verificationState: string; outcome: string | null; myResponse: string }>(`${this.baseUrl}/trips/${tripId}/arrival-confirmation`, { response });
  }

  getArrivalConfirmationStatus(tripId: number | string): Observable<ArrivalConfirmationStatus> {
    return this.http.get<ArrivalConfirmationStatus>(`${this.baseUrl}/trips/${tripId}/arrival-confirmation`);
  }

  submitNoShowReason(tripId: number | string, payload: { reason: string; details?: string }): Observable<{ disputed: boolean }> {
    return this.http.post<{ disputed: boolean }>(`${this.baseUrl}/trips/${tripId}/no-show-reason`, payload);
  }

  getHostReliability(userId: number | string): Observable<HostReliability> {
    return this.http.get<HostReliability>(`${this.baseUrl}/users/${userId}/reliability`);
  }

  getMyTrips(): Observable<(Trip & { requestStatus: string; requestId: number; hasReviewed: boolean; memberCount: number; travelers: { name: string; avatarUrl: string | null }[] })[]> {
    return this.http.get<(Trip & { requestStatus: string; requestId: number; hasReviewed: boolean; memberCount: number; travelers: { name: string; avatarUrl: string | null }[] })[]>(`${this.baseUrl}/me/trips`);
  }

  getMyHostedTrips(): Observable<Trip[]> {
    return this.http.get<Trip[]>(`${this.baseUrl}/me/hosting`);
  }

  getSavedTrips(): Observable<Trip[]> {
    return this.http.get<Trip[]>(`${this.baseUrl}/me/saved`);
  }

  isTripSaved(tripId: number): Observable<{ saved: boolean }> {
    return this.http.get<{ saved: boolean }>(`${this.baseUrl}/me/saved/${tripId}`);
  }

  saveTrip(tripId: number): Observable<{ saved: boolean }> {
    return this.http.post<{ saved: boolean }>(`${this.baseUrl}/me/saved/${tripId}`, {});
  }

  unsaveTrip(tripId: number): Observable<{ saved: boolean }> {
    return this.http.delete<{ saved: boolean }>(`${this.baseUrl}/me/saved/${tripId}`);
  }

  withdrawRequest(requestId: number): Observable<{ id: number; status: string }> {
    return this.http.patch<{ id: number; status: string }>(`${this.baseUrl}/requests/${requestId}`, { status: 'withdrawn' });
  }

  submitContact(payload: { name: string; email: string; subject: string; message: string }): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/contact`, payload);
  }

  getReviews(tripId: string): Observable<Review[]> {
    return this.http.get<Review[]>(`${this.baseUrl}/trips/${tripId}/reviews`);
  }

  submitReview(tripId: string, payload: { revieweeUserId: number; rating: number; comment?: string }): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.baseUrl}/trips/${tripId}/reviews`, payload);
  }

  getUser(userId: number | string): Observable<PublicUser> {
    return this.http.get<PublicUser>(`${this.baseUrl}/users/${userId}`);
  }

  getUserReviews(userId: number | string): Observable<UserReview[]> {
    return this.http.get<UserReview[]>(`${this.baseUrl}/users/${userId}/reviews`);
  }

  getUserPublicTrips(userId: number | string): Observable<{ hosted: Trip[]; traveledCount: number }> {
    return this.http.get<{ hosted: Trip[]; traveledCount: number }>(`${this.baseUrl}/users/${userId}/trips`);
  }

  verifyEmail(token: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/verify-email`, { token });
  }

  resendVerification(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/resend-verification`, {});
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.baseUrl}/auth/reset-password`, { token, password });
  }

  getNotifications(): Observable<AppNotification[]> {
    return this.http.get<AppNotification[]>(`${this.baseUrl}/me/notifications`);
  }

  getUnreadCount(): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.baseUrl}/me/notifications/unread-count`);
  }

  markAllNotificationsRead(): Observable<{ ok: boolean }> {
    return this.http.patch<{ ok: boolean }>(`${this.baseUrl}/me/notifications/read-all`, {});
  }

  saveFcmToken(token: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.baseUrl}/me/fcm-token`, { token });
  }

  sendPhoneOtp(phone: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.baseUrl}/me/phone/send-otp`, { phone });
  }

  verifyPhoneOtp(otp: string): Observable<User> {
    return this.http.post<User>(`${this.baseUrl}/me/phone/verify-otp`, { otp });
  }

  getConversations(): Observable<Conversation[]> {
    return this.http.get<Conversation[]>(`${this.baseUrl}/conversations`);
  }

  getMyTripChats(): Observable<TripChatSummary[]> {
    return this.http.get<TripChatSummary[]>(`${this.baseUrl}/me/trip-chats`);
  }

  startConversation(otherUserId: number, tripId?: number | null): Observable<{ id: number; userOneId: number; userTwoId: number; tripId: number | null }> {
    return this.http.post<{ id: number; userOneId: number; userTwoId: number; tripId: number | null }>(`${this.baseUrl}/conversations`, { otherUserId, tripId: tripId ?? null });
  }

  getConversationMessages(conversationId: number | string): Observable<DirectMessage[]> {
    return this.http.get<DirectMessage[]>(`${this.baseUrl}/conversations/${conversationId}/messages`);
  }

  sendDirectMessage(conversationId: number | string, message: string): Observable<DirectMessage> {
    return this.http.post<DirectMessage>(`${this.baseUrl}/conversations/${conversationId}/messages`, { message });
  }

  markConversationRead(conversationId: number | string): Observable<{ ok: boolean }> {
    return this.http.patch<{ ok: boolean }>(`${this.baseUrl}/conversations/${conversationId}/read`, {});
  }

  blockUser(userId: number): Observable<{ blocked: boolean }> {
    return this.http.post<{ blocked: boolean }>(`${this.baseUrl}/users/${userId}/block`, {});
  }

  unblockUser(userId: number): Observable<{ blocked: boolean }> {
    return this.http.delete<{ blocked: boolean }>(`${this.baseUrl}/users/${userId}/block`);
  }

  getMyBlockedUsers(): Observable<{ id: number; name: string; blockedAt: string }[]> {
    return this.http.get<{ id: number; name: string; blockedAt: string }[]>(`${this.baseUrl}/me/blocks`);
  }

  submitReport(payload: { reportedUserId?: number | null; tripId?: number | null; conversationId?: number | null; reason: string; details?: string; alsoBlock?: boolean }): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.baseUrl}/reports`, payload);
  }

  triggerSos(tripId: number | string, latitude?: number, longitude?: number): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.baseUrl}/trips/${tripId}/sos`, { latitude, longitude });
  }

  startTracking(tripId: number | string): Observable<TrackingSession> {
    return this.http.post<TrackingSession>(`${this.baseUrl}/trips/${tripId}/tracking/start`, {});
  }

  stopTracking(tripId: number | string): Observable<{ stopped: boolean }> {
    return this.http.post<{ stopped: boolean }>(`${this.baseUrl}/trips/${tripId}/tracking/stop`, {});
  }

  getTrackingSession(tripId: number | string): Observable<{ session: TrackingSession | null; hostPosition: TrackingPosition | null }> {
    return this.http.get<{ session: TrackingSession | null; hostPosition: TrackingPosition | null }>(`${this.baseUrl}/trips/${tripId}/tracking/session`);
  }

  postLocation(tripId: number | string, point: {
    latitude: number; longitude: number; speedKmh?: number | null; heading?: number | null; accuracyM?: number | null; recordedAt?: string;
  }): Observable<{ stored: number; autoStopSharing?: boolean }> {
    return this.http.post<{ stored: number; autoStopSharing?: boolean }>(`${this.baseUrl}/trips/${tripId}/tracking/location`, point);
  }

  postLocationBatch(tripId: number | string, points: Array<{
    latitude: number; longitude: number; speedKmh?: number | null; heading?: number | null; accuracyM?: number | null; recordedAt?: string;
  }>): Observable<{ stored: number }> {
    return this.http.post<{ stored: number }>(`${this.baseUrl}/trips/${tripId}/tracking/location`, { points });
  }

  pauseTracking(tripId: number | string, reason: string, expectedMinutes: number): Observable<TrackingSession> {
    return this.http.post<TrackingSession>(`${this.baseUrl}/trips/${tripId}/tracking/pause`, { reason, expectedMinutes });
  }

  resumeTracking(tripId: number | string): Observable<TrackingSession> {
    return this.http.post<TrackingSession>(`${this.baseUrl}/trips/${tripId}/tracking/resume`, {});
  }

  setTrackingShare(tripId: number | string, sharing: boolean): Observable<{ sharing: boolean }> {
    return this.http.post<{ sharing: boolean }>(`${this.baseUrl}/trips/${tripId}/tracking/share`, { sharing });
  }

  uploadTripImage(tripId: number | string, file: File): Observable<{ pendingImageUrl: string }> {
    const form = new FormData();
    form.append('image', file);
    return this.http.post<{ pendingImageUrl: string }>(`${this.baseUrl}/trips/${tripId}/image`, form);
  }

  uploadAvatar(file: File): Observable<{ pendingAvatarUrl: string }> {
    const form = new FormData();
    form.append('avatar', file);
    return this.http.post<{ pendingAvatarUrl: string }>(`${this.baseUrl}/me/avatar`, form);
  }

  removeAvatar(): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`${this.baseUrl}/me/avatar`);
  }

  getAdminReviews(): Observable<ImageReview[]> {
    return this.http.get<ImageReview[]>(`${this.baseUrl}/admin/reviews`);
  }

  approveReview(id: number): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/admin/reviews/${id}/approve`, {});
  }

  rejectReview(id: number, reason?: string): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/admin/reviews/${id}/reject`, { reason });
  }
}
