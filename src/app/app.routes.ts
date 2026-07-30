import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { hostGuard } from './guards/host.guard';
import { adminGuard } from './guards/admin.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/landing-page.component').then(m => m.LandingPageComponent) },
  { path: 'discover', loadComponent: () => import('./pages/discover-page.component').then(m => m.DiscoverPageComponent) },
  { path: 'hosts', loadComponent: () => import('./pages/hosts-directory-page.component').then(m => m.HostsDirectoryPageComponent) },
  { path: 'trips/:slug', loadComponent: () => import('./pages/trip-detail-page.component').then(m => m.TripDetailPageComponent) },
  { path: 'trips/:id/chat', loadComponent: () => import('./pages/chat-page.component').then(m => m.ChatPageComponent), canActivate: [authGuard] },
  { path: 'trips/:id/edit', loadComponent: () => import('./pages/edit-trip-page.component').then(m => m.EditTripPageComponent), canActivate: [hostGuard] },
  { path: 'trips/:id/requests', loadComponent: () => import('./pages/trip-requests-page.component').then(m => m.TripRequestsPageComponent), canActivate: [hostGuard] },
  { path: 'my-trips', loadComponent: () => import('./pages/my-trips-page.component').then(m => m.MyTripsPageComponent), canActivate: [authGuard] },
  { path: 'me', loadComponent: () => import('./pages/profile-overview-page.component').then(m => m.ProfileOverviewPageComponent), canActivate: [authGuard] },
  { path: 'me/about', loadComponent: () => import('./pages/profile-about-page.component').then(m => m.ProfileAboutPageComponent), canActivate: [authGuard] },
  { path: 'me/verification', loadComponent: () => import('./pages/profile-verification-page.component').then(m => m.ProfileVerificationPageComponent), canActivate: [authGuard] },
  { path: 'me/reviews', loadComponent: () => import('./pages/profile-reviews-page.component').then(m => m.ProfileReviewsPageComponent), canActivate: [authGuard] },
  { path: 'me/vehicle', loadComponent: () => import('./pages/profile-vehicle-page.component').then(m => m.ProfileVehiclePageComponent), canActivate: [authGuard] },
  { path: 'me/preferences', loadComponent: () => import('./pages/profile-preferences-page.component').then(m => m.ProfilePreferencesPageComponent), canActivate: [authGuard] },
  { path: 'me/achievements', loadComponent: () => import('./pages/profile-achievements-page.component').then(m => m.ProfileAchievementsPageComponent), canActivate: [authGuard] },
  { path: 'me/gallery', loadComponent: () => import('./pages/profile-gallery-page.component').then(m => m.ProfileGalleryPageComponent), canActivate: [authGuard] },
  { path: 'messages', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'messages/trip/:tripId', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'messages/:id', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'host/create', loadComponent: () => import('./pages/create-trip-page.component').then(m => m.CreateTripPageComponent), canActivate: [hostGuard] },
  { path: 'host/dashboard', loadComponent: () => import('./pages/host-dashboard-redirect.component').then(m => m.HostDashboardRedirectComponent) },
  { path: 'auth', loadComponent: () => import('./pages/auth-page.component').then(m => m.AuthPageComponent) },
  { path: 'profile', loadComponent: () => import('./pages/guest-profile-page.component').then(m => m.GuestProfilePageComponent) },
  { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password-page.component').then(m => m.ForgotPasswordPageComponent) },
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password-page.component').then(m => m.ResetPasswordPageComponent) },
  { path: 'verify-email', loadComponent: () => import('./pages/verify-email-page.component').then(m => m.VerifyEmailPageComponent) },
  { path: 'help', loadComponent: () => import('./pages/help-page.component').then(m => m.HelpPageComponent) },
  { path: 'users/:id', loadComponent: () => import('./pages/user-profile-page.component').then(m => m.UserProfilePageComponent) },
  { path: 'users/:id/about', loadComponent: () => import('./pages/profile-about-page.component').then(m => m.ProfileAboutPageComponent) },
  { path: 'users/:id/verification', loadComponent: () => import('./pages/profile-verification-page.component').then(m => m.ProfileVerificationPageComponent) },
  { path: 'users/:id/reviews', loadComponent: () => import('./pages/profile-reviews-page.component').then(m => m.ProfileReviewsPageComponent) },
  { path: 'users/:id/vehicle', loadComponent: () => import('./pages/profile-vehicle-page.component').then(m => m.ProfileVehiclePageComponent) },
  { path: 'users/:id/preferences', loadComponent: () => import('./pages/profile-preferences-page.component').then(m => m.ProfilePreferencesPageComponent) },
  { path: 'users/:id/gallery', loadComponent: () => import('./pages/profile-gallery-page.component').then(m => m.ProfileGalleryPageComponent) },
  { path: 'users/:id/trips', loadComponent: () => import('./pages/profile-trips-page.component').then(m => m.ProfileTripsPageComponent) },
  { path: 'admin/reviews', loadComponent: () => import('./pages/admin-reviews-page.component').then(m => m.AdminReviewsPageComponent), canActivate: [adminGuard] },
  { path: '**', redirectTo: '' }
];
