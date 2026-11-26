/** Operator + contact details shown on the Terms, Privacy, Refund and Contact pages.
 *  Payment gateways (Razorpay etc.) check these pages before approving an account, and Indian
 *  IT Rules require a named grievance officer — fill every [bracketed] value before publishing. */
export const LEGAL_INFO = {
  brand: 'CoRoute',
  website: 'https://coroute.in',
  /** Legal name of the person or business operating CoRoute. */
  operatorName: '[Operator legal name]',
  supportEmail: '[support@coroute.in]',
  supportPhone: '[+91 XXXXX XXXXX]',
  /** Postal address — required by payment gateways on the Contact page. */
  address: '[Full postal address, City, State, PIN]',
  /** City whose courts have jurisdiction under the Terms. */
  jurisdictionCity: '[City]',
  grievanceOfficer: {
    name: '[Grievance officer name]',
    email: '[grievance@coroute.in]'
  },
  supportHours: 'Monday to Saturday, 10:00 AM – 6:00 PM IST',
  effectiveDate: '26 November 2026'
};
