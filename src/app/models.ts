export interface Host {
  id: number;
  name: string;
  rating: number;
  verified: boolean;
  reviewCount?: number;
  city?: string | null;
  gender?: string | null;
  role?: string | null;
  bio?: string | null;
  tripsCompleted?: number;
  responseRate?: number | null;
  responseTime?: string | null;
  languages?: string[] | null;
  interests?: string[] | null;
  vehicleInfo?: string | null;
  memberSince?: string | null;
  avatarUrl?: string | null;
}

export type UserRole = 'host' | 'traveler' | 'both';
export type UserGender = 'female' | 'male' | 'prefer_not_to_say';

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  role: UserRole;
  gender?: UserGender | null;
  rating: number;
  verified: boolean;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  bio?: string;
  languages?: string[] | null;
  interests?: string[] | null;
  vehicleInfo?: string | null;
  memberSince?: string | null;
  avatarUrl?: string | null;
  pendingAvatarUrl?: string | null;
  isAdmin?: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
  /** Google sign-in only: account still lacks phone/city (Google doesn't provide them). */
  needsProfile?: boolean;
}

export type GenderPreference = 'mix' | 'women_only' | 'men_only';

export interface ItineraryActivity {
  time: string;
  label: string;
}

export interface ItineraryStop {
  stopName: string;
  startDay: number;
  endDay: number;
  activities: ItineraryActivity[];
}

export interface RoutePoint {
  label: string;
  kind: 'pickup' | 'stop' | 'dropoff';
  lat: number;
  lng: number;
}

export interface TrackingSession {
  id: number;
  tripId: number;
  hostUserId: number;
  status: 'active' | 'paused' | 'completed' | 'cancelled';
  startedAt: string;
  endedAt: string | null;
  pauseReason: string | null;
  pauseStartedAt: string | null;
  pauseExpectedMinutes: number | null;
}

export interface TrackingPosition {
  userId: number;
  role: 'host' | 'traveler';
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyM: number | null;
  recordedAt: string;
}

export interface Trip {
  id: number;
  hostId?: number;
  title: string;
  origin: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  endDate?: string | null;
  tripType?: string;
  seatsTotal: number;
  seatsLeft: number;
  estimatedSplit: number;
  vibe: string;
  travelMode: string;
  status: string;
  genderPreference: GenderPreference;
  category?: string | null;
  description: string;
  tags?: string[];
  meetingPoint: string;
  rules?: string[];
  host: Host;
  itinerary?: any[];
  routePoints?: RoutePoint[];
  requests?: JoinRequest[];
  messages?: ChatMessage[];
  /** Current logged-in user's join-request status on this trip, from the /trips list endpoint only. */
  myRequestStatus?: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'removed' | 'awaiting_payment' | 'expired' | null;
  customImageUrl?: string | null;
  pendingImageUrl?: string | null;
  outcome?: string | null;
  verificationState?: string;
  verificationPromptSentAt?: string | null;
  autoCompletedAt?: string | null;
  completionPromptSentAt?: string | null;
  noShowReason?: string | null;
  noShowReasonDetails?: string | null;
  noShowReasonSubmittedAt?: string | null;
  postponedAt?: string | null;
}

export interface ArrivalConfirmationStatus {
  myResponse: 'arrived' | 'no_show' | null;
  arrivedCount: number;
  noShowCount: number;
  minRequired: number;
  approvedCount: number;
  verificationState: string;
  outcome: string | null;
}

export interface HostReliability {
  completedTrips: number;
  cancelledTrips: number;
  verifiedNoShows: number;
  reliabilityScore: number | null;
}

export interface JoinRequest {
  id: number;
  tripId: number;
  travelerId: number;
  travelerName: string;
  travelerAvatarUrl?: string | null;
  travelerRating?: number | null;
  travelerReviewCount?: number;
  intro: string;
  pickupPreference: string;
  /** pending | approved | rejected | withdrawn | removed | awaiting_payment (approved, booking fee unpaid) | expired */
  status: string;
  /** Set while status is 'awaiting_payment' — the seat is held until then. */
  paymentDueAt?: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  tripId: number;
  senderId: number;
  senderName: string;
  message: string;
  createdAt: string;
}

export type ExpenseShareStatus = 'self' | 'pending' | 'pending_confirmation' | 'settled' | 'disputed';

export interface ExpenseShare {
  userId: number;
  userName: string;
  userAvatarUrl: string | null;
  amount: number;
  status: ExpenseShareStatus;
}

export interface TripExpense {
  id: number;
  tripId: number;
  expenseType: string;
  amount: number;
  notes: string;
  paidBy: number;
  paidByName: string;
  paidByAvatarUrl: string | null;
  createdAt: string;
  updatedAt?: string;
  shares: ExpenseShare[];
}

export interface LandingReview {
  id: number;
  rating: number;
  comment: string;
  reviewerName: string;
  reviewerAvatarUrl?: string | null;
  destination: string;
}

export interface TopHost {
  id: number;
  name: string;
  rating: number;
  verified: boolean;
  avatarUrl?: string | null;
  city: string | null;
  bio: string | null;
  memberSince: string | null;
  tripsHosted: number;
  tripsCompleted: number;
  tripsTravelled: number;
  reviewCount: number;
}

export interface LandingData {
  stats: {
    openTrips: number;
    activeHosts: number;
    verifiedTravelers: number;
    totalTrips: number;
    totalUsers: number;
    avgRating: number | null;
    totalReviews: number;
  };
  featuredTrips: Trip[];
  categories: {
    travelModes: string[];
    vibes: string[];
    preferences: string[];
  };
  destinations: { name: string; trips: number }[];
  reviews: LandingReview[];
  communityAvatars: { id: number; name: string; avatarUrl: string | null }[];
  womenOnlyTrips: Trip[];
  featuredHosts: TopHost[];
}

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  tripId: number | null;
  conversationId: number | null;
  readAt: string | null;
  createdAt: string;
}

export interface Conversation {
  id: number;
  otherUserId: number;
  otherUserName: string;
  otherUserAvatarUrl?: string | null;
  otherUserRole: UserRole;
  tripId: number | null;
  tripTitle: string | null;
  lastMessage: string | null;
  lastMessageAt: string;
  unreadCount: number;
}

export interface TripChatSummary {
  id: number;
  title: string;
  origin: string;
  destination: string;
  status: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastSenderId: number | null;
  lastSenderName: string | null;
}

export interface DirectMessage {
  id: number;
  conversationId: number;
  senderId: number;
  senderName: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface CallContact {
  id: number;
  name: string;
  phone: string;
  avatarUrl?: string | null;
  isHost: boolean;
}

export interface Review {
  id: number;
  tripId: number;
  reviewerUserId: number;
  reviewerName: string;
  reviewerAvatarUrl?: string | null;
  revieweeUserId: number;
  revieweeName: string;
  rating: number;
  comment?: string;
  createdAt: string;
  tripsWithHost?: number;
}

export interface PublicUser {
  id: number;
  name: string;
  city?: string;
  role: UserRole;
  gender?: UserGender | null;
  rating: number;
  verified: boolean;
  bio?: string;
  reviewCount: number;
  languages?: string[] | null;
  interests?: string[] | null;
  vehicleInfo?: string | null;
  avatarUrl?: string | null;
}

export interface ImageReview {
  id: number;
  type: 'avatar' | 'trip';
  targetId: number;
  imageUrl: string;
  createdAt: string;
  submittedByUserId: number;
  submittedByName: string;
  submittedByEmail: string;
}

export interface UserReview {
  id: number;
  tripId: number;
  tripTitle: string;
  reviewerUserId: number;
  reviewerName: string;
  reviewerAvatarUrl?: string | null;
  rating: number;
  comment?: string;
  createdAt: string;
}
