// Booking fee: a one-time fee per trip the traveler pays CoRoute. It confirms their seat once the
// host approves (the seat is held in 'awaiting_payment' until then) and lets them message the host.
// With env.bookingFeeInr = 0 the whole flow is off and approvals behave exactly as before.
//
// Only the 'mock' provider exists for now (instant fake payment, for testing). A real gateway
// (Razorpay) slots in at createOrder/confirmPayment without changing the callers.
import { parseIstTimestamp } from '../utils/dates.js';

const MIN_HOLD_MINUTES = 60;
const WITHDRAW_REFUND_HOURS = 48;

export function createBookingFeeService(repository, env) {
  return {
    get fee() {
      return env.bookingFeeInr;
    },

    get enabled() {
      return env.bookingFeeInr > 0;
    },

    async isRequired(tripId, userId) {
      return this.enabled && !(await repository.hasPaidBookingFee(tripId, userId));
    },

    hasPaid(tripId, userId) {
      return repository.hasPaidBookingFee(tripId, userId);
    },

    // How long an approved traveler has to pay: the configured hold, cut short so it ends before
    // departure, but never under an hour so there's always a fair chance to pay.
    holdMinutes(trip) {
      const holdMinutes = env.seatHoldHours * 60;
      const departure = trip?.departureDate
        ? parseIstTimestamp(`${trip.departureDate} ${trip.departureTime || '00:00'}:00`.slice(0, 19))
        : null;
      if (!departure || Number.isNaN(departure.getTime())) return holdMinutes;
      const minutesToDeparture = Math.floor((departure.getTime() - Date.now()) / 60000);
      return Math.max(MIN_HOLD_MINUTES, Math.min(holdMinutes, minutesToDeparture));
    },

    getRequestForTripUser(tripId, userId) {
      return repository.getRequestForTripUser(tripId, userId);
    },

    getOrder(id) {
      return repository.getBookingFeeOrder(id);
    },

    canMessageWithoutFee(requesterId, otherUserId) {
      return repository.canMessageWithoutFee(requesterId, otherUserId);
    },

    overdueHolds(tripId = null) {
      return repository.getOverdueBookingHolds(tripId);
    },

    claimHoldsNeedingReminder(minutes) {
      return repository.claimBookingHoldsNeedingReminder(minutes);
    },

    // Refund policy: host rejects/removes → refund; traveler withdraws → refund only if departure is
    // still ≥48h away. Returns true if a paid fee was refunded. (Mock: recorded only; a real gateway
    // issues the refund here.)
    async refundIfEligible(tripId, userId, reason, departureDate) {
      if (reason === 'withdrawn') {
        const departure = departureDate ? new Date(`${String(departureDate).slice(0, 10)}T00:00:00+05:30`) : null;
        if (!departure || departure.getTime() - Date.now() < WITHDRAW_REFUND_HOURS * 3600_000) return false;
      }
      return (await repository.refundBookingFees(tripId, userId)).length > 0;
    },

    // Host cancelled the trip: refund everyone who paid. Returns the refunded user ids.
    refundAllForTrip(tripId) {
      return repository.refundBookingFees(tripId);
    },

    createOrder(tripId, userId) {
      return repository.createBookingFeeOrder(tripId, userId, env.bookingFeeInr, env.paymentProvider);
    },

    // Marks the order paid and, if the traveler's request was waiting on this payment, confirms it.
    // Returns { requestId, confirmedSeat } so the caller can send notifications.
    async confirmPayment(order, providerPaymentId) {
      const updated = await repository.markBookingFeePaid(order.id, providerPaymentId);
      if (!updated) return null;
      const request = await repository.getRequestForTripUser(order.tripId, order.userId);
      if (request?.status === 'awaiting_payment') {
        await repository.updateRequestStatus(request.id, 'approved');
        return { requestId: request.id, confirmedSeat: true };
      }
      return { requestId: request?.id ?? null, confirmedSeat: false };
    }
  };
}
