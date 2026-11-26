const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
const PHONE_RE = /^[+]?[0-9][0-9 \-]{9,14}$/;

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 180 && EMAIL_RE.test(email);
}

function isStrongPassword(password) {
  return typeof password === 'string' && PASSWORD_RE.test(password);
}

function isValidPhone(phone) {
  return typeof phone === 'string' && PHONE_RE.test(phone.trim());
}

function isNonEmptyString(value, maxLen) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function isPositiveNumber(value, max) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= max;
}

function isValidDateStr(value) {
  if (typeof value !== 'string') return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

const SEATS_MAX = 20;
const PRICE_MAX = 100000;
const DEPARTURE_MAX_DAYS_AHEAD = 365;
const TRIP_MAX_DURATION_DAYS = 60;
const EXPENSE_TYPES = ['Fuel', 'Tolls', 'Food', 'Stay', 'Other'];

function validateTripPayload(payload, { partial = false } = {}) {
  const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);

  if ((!partial || has('title')) && !isNonEmptyString(payload.title, 180)) {
    return 'Title is required and must be 180 characters or fewer.';
  }
  if ((!partial || has('origin')) && !isNonEmptyString(payload.origin, 120)) {
    return 'Origin is required and must be 120 characters or fewer.';
  }
  if ((!partial || has('destination')) && !isNonEmptyString(payload.destination, 120)) {
    return 'Destination is required and must be 120 characters or fewer.';
  }
  if ((!partial || has('meetingPoint')) && !isNonEmptyString(payload.meetingPoint, 180)) {
    return 'Meeting point is required and must be 180 characters or fewer.';
  }
  if ((!partial || has('description')) && !isNonEmptyString(payload.description, 5000)) {
    return 'Description is required and must be 5000 characters or fewer.';
  }
  if ((!partial || has('seatsTotal')) && !isPositiveNumber(payload.seatsTotal, SEATS_MAX)) {
    return `Seats must be a whole number between 1 and ${SEATS_MAX}.`;
  }
  if (has('seatsTotal') && !Number.isInteger(Number(payload.seatsTotal))) {
    return 'Seats must be a whole number.';
  }
  if ((!partial || has('estimatedSplit')) && !isPositiveNumber(payload.estimatedSplit, PRICE_MAX)) {
    return `Estimated split must be a positive amount up to ₹${PRICE_MAX.toLocaleString('en-IN')}.`;
  }
  if ((!partial || has('departureDate')) && !isValidDateStr(payload.departureDate)) {
    return 'A valid departure date is required.';
  }
  if (has('departureDate') && payload.status !== 'draft') {
    // departure_date/departure_time are entered as IST wall-clock values, but the server may
    // run in UTC — correct "now" to IST so a same-day-past-time departure is actually caught.
    const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayIstStr = nowIst.toISOString().slice(0, 10);
    if (payload.departureDate < todayIstStr) {
      return 'Departure date cannot be in the past.';
    }
    const maxDepartureIstStr = new Date(nowIst.getTime() + DEPARTURE_MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (payload.departureDate > maxDepartureIstStr) {
      return `Departure date cannot be more than ${DEPARTURE_MAX_DAYS_AHEAD} days out.`;
    }
    if (payload.departureDate === todayIstStr && has('departureTime') && payload.departureTime) {
      const nowIstTimeStr = nowIst.toISOString().slice(11, 16);
      if (payload.departureTime <= nowIstTimeStr) {
        return 'Departure time cannot be in the past for a same-day trip.';
      }
    }
  }
  if (payload.endDate) {
    if (!isValidDateStr(payload.endDate)) {
      return 'End date is invalid.';
    }
    const depForEnd = payload.departureDate;
    if (depForEnd && new Date(payload.endDate).getTime() <= new Date(depForEnd).getTime()) {
      return 'End date must be after the departure date.';
    }
    if (depForEnd) {
      const durationDays = (new Date(payload.endDate).getTime() - new Date(depForEnd).getTime()) / (24 * 60 * 60 * 1000);
      if (durationDays > TRIP_MAX_DURATION_DAYS) {
        return `Trip duration cannot be more than ${TRIP_MAX_DURATION_DAYS} days.`;
      }
    }
  }
  if (has('genderPreference') && payload.genderPreference != null && !GENDER_PREFERENCES.includes(payload.genderPreference)) {
    return 'Invalid gender preference.';
  }
  return null;
}

const GENDER_PREFERENCES = ['mix', 'women_only', 'men_only'];

// Women-only trips are for women and men-only trips for men — on both sides: who may host one
// and who may join one. Users with no gender or 'prefer_not_to_say' can only host/join mixed trips.
function genderPreferenceError(genderPreference, userGender, as) {
  if (genderPreference === 'women_only' && userGender !== 'female') {
    return as === 'host' ? 'Only female hosts can create women-only trips.' : 'This trip is for women only.';
  }
  if (genderPreference === 'men_only' && userGender !== 'male') {
    return as === 'host' ? 'Only male hosts can create men-only trips.' : 'This trip is for men only.';
  }
  return null;
}

export {
  isValidEmail,
  isStrongPassword,
  isValidPhone,
  isNonEmptyString,
  isPositiveNumber,
  isValidDateStr,
  validateTripPayload,
  genderPreferenceError,
  SEATS_MAX,
  PRICE_MAX,
  EXPENSE_TYPES,
};
