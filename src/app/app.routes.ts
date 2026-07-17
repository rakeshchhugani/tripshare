import { Routes } from '@angular/router';
import { AuthPageComponent } from './pages/auth-page.component';
import { GuestProfilePageComponent } from './pages/guest-profile-page.component';
import { ChatPageComponent } from './pages/chat-page.component';
import { CreateTripPageComponent } from './pages/create-trip-page.component';
import { DiscoverPageComponent } from './pages/discover-page.component';
import { EditTripPageComponent } from './pages/edit-trip-page.component';
import { HelpPageComponent } from './pages/help-page.component';
import { HostDashboardPageComponent } from './pages/host-dashboard-page.component';
import { LandingPageComponent } from './pages/landing-page.component';
import { MessagesPageComponent } from './pages/messages-page.component';
import { ProfileOverviewPageComponent } from './pages/profile-overview-page.component';
import { MyTripsPageComponent } from './pages/my-trips-page.component';
import { TripDetailPageComponent } from './pages/trip-detail-page.component';
import { UserProfilePageComponent } from './pages/user-profile-page.component';
import { ForgotPasswordPageComponent } from './pages/forgot-password-page.component';
import { ResetPasswordPageComponent } from './pages/reset-password-page.component';
import { VerifyEmailPageComponent } from './pages/verify-email-page.component';
import { authGuard } from './guards/auth.guard';
import { hostGuard } from './guards/host.guard';
import { adminGuard } from './guards/admin.guard';
import { AdminReviewsPageComponent } from './pages/admin-reviews-page.component';

export const routes: Routes = [
  { path: '', component: LandingPageComponent },
  { path: 'discover', component: DiscoverPageComponent },
  { path: 'trips/:id', component: TripDetailPageComponent },
  { path: 'trips/:id/chat', component: ChatPageComponent, canActivate: [authGuard] },
  { path: 'trips/:id/edit', component: EditTripPageComponent, canActivate: [hostGuard] },
  { path: 'my-trips', component: MyTripsPageComponent, canActivate: [authGuard] },
  { path: 'me', component: ProfileOverviewPageComponent, canActivate: [authGuard] },
  { path: 'messages', component: MessagesPageComponent, canActivate: [authGuard] },
  { path: 'messages/trip/:tripId', component: MessagesPageComponent, canActivate: [authGuard] },
  { path: 'messages/:id', component: MessagesPageComponent, canActivate: [authGuard] },
  { path: 'host/create', component: CreateTripPageComponent, canActivate: [hostGuard] },
  { path: 'host/dashboard', component: HostDashboardPageComponent, canActivate: [hostGuard] },
  { path: 'auth', component: AuthPageComponent },
  { path: 'profile', component: GuestProfilePageComponent },
  { path: 'forgot-password', component: ForgotPasswordPageComponent },
  { path: 'reset-password', component: ResetPasswordPageComponent },
  { path: 'verify-email', component: VerifyEmailPageComponent },
  { path: 'help', component: HelpPageComponent },
  { path: 'users/:id', component: UserProfilePageComponent },
  { path: 'admin/reviews', component: AdminReviewsPageComponent, canActivate: [adminGuard] },
  { path: '**', redirectTo: '' }
];
