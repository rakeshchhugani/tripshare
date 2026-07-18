export interface TripStatusInput {
  status: string;
  seatsLeft: number;
  outcome?: string | null;
  verificationState?: string;
  isDepartureOverdue?: boolean;
}

/**
 * Combines the trip's lifecycle status with its (separate) outcome/verification fields into
 * one display badge — extending the pre-existing "fake a display status" pattern (this used to
 * only synthesize 'overdue'/'sold_out'; it now also folds in the no-show verification pipeline).
 */
export function effectiveTripBadge(input: TripStatusInput): string {
  const { status, seatsLeft, outcome, verificationState, isDepartureOverdue } = input;
  if (outcome === 'host_no_show') return 'host_no_show';
  if (outcome === 'under_review') return 'under_review';
  if (outcome === 'outcome_unknown') return 'outcome_unknown';
  if (outcome === 'expired') return 'expired';
  if (verificationState === 'waiting') return 'pending_verification';
  if (status === 'open' && isDepartureOverdue) return 'awaiting_host';
  if (status === 'open' && seatsLeft <= 0) return 'sold_out';
  return status;
}

const LABELS: Record<string, string> = {
  draft: 'Draft',
  open: 'Trip is Open',
  sold_out: 'Sold Out',
  awaiting_host: 'Awaiting Host',
  pending_verification: 'Pending Verification',
  host_no_show: 'Host No-show',
  under_review: 'Under Review',
  outcome_unknown: 'Outcome Unknown',
  expired: 'Expired',
  in_progress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export function tripStatusLabel(badge: string): string {
  return LABELS[badge] ?? badge.replace(/_/g, ' ');
}

export interface TripHealthCopy {
  title: string;
  body: string;
}

const HEALTH_COPY: Record<string, TripHealthCopy> = {
  awaiting_host: {
    title: 'Awaiting Host',
    body: "Departure time has passed. Waiting for the host to start the trip.",
  },
  pending_verification: {
    title: 'Pending Verification',
    body: "We're checking with participants whether the host arrived. You'll be notified once this is resolved.",
  },
  host_no_show: {
    title: 'Host No-show',
    body: 'Participants confirmed the host did not arrive for this trip.',
  },
  under_review: {
    title: 'Under Review',
    body: "Responses were conflicting, or the host has disputed the outcome. This is being looked into — no impact on anyone yet.",
  },
  outcome_unknown: {
    title: 'Outcome Unknown',
    body: "We couldn't verify whether this trip happened. No penalty to anyone.",
  },
  expired: {
    title: 'Expired',
    body: 'This trip had no travelers and closed automatically once its departure time passed.',
  },
};

/** Returns null for ordinary statuses already covered by existing UI (open/in_progress/completed/etc). */
export function tripHealthCopy(badge: string): TripHealthCopy | null {
  return HEALTH_COPY[badge] ?? null;
}

export type TripHealthTier = 'good' | 'warn' | 'critical' | 'neutral';

const TIERS: Record<string, TripHealthTier> = {
  awaiting_host: 'warn',
  pending_verification: 'warn',
  under_review: 'warn',
  host_no_show: 'critical',
  cancelled: 'critical',
  outcome_unknown: 'neutral',
  expired: 'neutral',
  draft: 'neutral',
  closed: 'neutral',
  sold_out: 'neutral',
  open: 'good',
  in_progress: 'good',
  completed: 'good',
};

export function tripHealthTier(badge: string): TripHealthTier {
  return TIERS[badge] ?? 'neutral';
}
