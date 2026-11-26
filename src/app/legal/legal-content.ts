import { LEGAL_INFO as L } from './legal-info';

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDoc {
  title: string;
  summary: string;
  sections: LegalSection[];
}

export type LegalDocKey = 'terms' | 'privacy' | 'refunds';

// Plain-language drafts written for CoRoute's current product. They are a starting point, not
// legal advice — have a lawyer review them (especially Terms §3 and the Refund policy) before
// relying on them or submitting them to a payment gateway.
export const LEGAL_DOCS: Record<LegalDocKey, LegalDoc> = {
  terms: {
    title: 'Terms of Service',
    summary: `These terms govern your use of ${L.brand}. By creating an account or using the app, you agree to them.`,
    sections: [
      {
        heading: '1. Who we are',
        paragraphs: [
          `${L.brand} (${L.website}) is operated by ${L.operatorName} ("${L.brand}", "we", "us"). ${L.brand} is an online platform that helps people find others travelling on similar routes and plan shared trips together.`
        ]
      },
      {
        heading: '2. Eligibility and your account',
        bullets: [
          'You must be at least 18 years old to use CoRoute.',
          'You must give accurate information — including your name, phone number and gender — and keep it up to date. Your gender is used to apply women-only and men-only trip rules and cannot be changed after it is set.',
          'You are responsible for keeping your login secure and for everything done through your account.',
          'One person, one account. Accounts may not be shared, sold or transferred.'
        ]
      },
      {
        heading: '3. What CoRoute is — and is not',
        paragraphs: [
          'CoRoute is a platform that connects hosts and travellers. We are not a travel agent, tour operator or transport provider, we do not own or operate vehicles, and we are not a party to the arrangements between hosts and travellers.',
          'Amounts shown on a trip (such as the estimated split) are contributions towards shared trip costs like fuel, tolls and stays. Hosts must not use CoRoute to run a commercial transport service or to make a profit from carrying passengers.'
        ]
      },
      {
        heading: '4. Hosting a trip',
        bullets: [
          'Describe your trip honestly — route, dates, costs, vehicle and any rules.',
          'If you drive, you must hold a valid driving licence, and your vehicle must be roadworthy, registered and insured as required by law.',
          'Women-only trips can only be hosted by women and men-only trips only by men.',
          'Respond to join requests promptly and tell your group as early as possible if plans change. Repeated last-minute cancellations or no-shows are shown on your profile and may lead to suspension.'
        ]
      },
      {
        heading: '5. Joining a trip',
        bullets: [
          'Read the trip details and the host’s rules before requesting to join.',
          'Arrive on time at the agreed pickup point and pay your agreed share of costs.',
          'Withdraw through the app as early as possible if you can no longer travel.'
        ]
      },
      {
        heading: '6. Payments and booking fees',
        paragraphs: [
          'CoRoute does not collect or hold money for trips. Trip costs (such as the per-person cost shown on a trip) are paid directly to the host or between members, as you agree with them.',
          'CoRoute may charge travellers a one-time booking fee per trip. It confirms your seat once the host approves you, and lets you message the host. The amount is always shown before you pay. If the host approves you and you do not pay within the time shown, your held seat is released. Refunds are handled under our Refund & Cancellation Policy.'
        ]
      },
      {
        heading: '7. Safety features',
        paragraphs: [
          'Live location sharing, SOS alerts, verification badges and reviews are provided to help you travel more safely, but they do not guarantee anyone’s identity, conduct or safety. Use your own judgement, and in an emergency contact local emergency services (112 in India) first.'
        ]
      },
      {
        heading: '8. Your conduct and content',
        paragraphs: ['You must not:'],
        bullets: [
          'harass, threaten, discriminate against or endanger anyone;',
          'post false, misleading, offensive or unlawful content, or impersonate anyone;',
          'use CoRoute for any illegal activity, including carrying prohibited goods;',
          'scrape, overload or interfere with the service, or misuse other users’ personal information.'
        ]
      },
      {
        heading: '',
        paragraphs: [
          'You keep ownership of the content you post (such as photos, reviews and messages) and give us permission to host and display it within CoRoute to operate the service. Reviews must reflect genuine experiences.'
        ]
      },
      {
        heading: '9. Suspension and termination',
        paragraphs: [
          'We may warn, restrict, suspend or remove accounts that break these terms or put others at risk. You can delete your account at any time from your profile, unless you have an active trip.'
        ]
      },
      {
        heading: '10. Liability',
        paragraphs: [
          'Trips are arranged and undertaken by users at their own risk. To the extent permitted by law, CoRoute is not liable for the acts or omissions of hosts or travellers, or for injury, loss or damage arising from a trip. Our total liability to you for any claim relating to the service is limited to the amount (if any) you paid to CoRoute in the 12 months before the claim.',
          'You agree to compensate CoRoute for losses caused by your breach of these terms or of the law.'
        ]
      },
      {
        heading: '11. Changes to these terms',
        paragraphs: [
          'We may update these terms from time to time. We will show the new effective date on this page and, for significant changes, notify you in the app or by email. Continuing to use CoRoute means you accept the updated terms.'
        ]
      },
      {
        heading: '12. Governing law and grievances',
        paragraphs: [
          `These terms are governed by the laws of India, and the courts at ${L.jurisdictionCity} have exclusive jurisdiction.`,
          `Complaints can be sent to our Grievance Officer, ${L.grievanceOfficer.name}, at ${L.grievanceOfficer.email}. We acknowledge complaints within 24 hours and aim to resolve them within 15 days.`
        ]
      }
    ]
  },

  privacy: {
    title: 'Privacy Policy',
    summary: `This policy explains what personal data ${L.brand} collects, why, who it is shared with, and the choices you have.`,
    sections: [
      {
        heading: '1. Data we collect',
        bullets: [
          'Account details: name, email address, phone number, city, gender, password (stored only as a secure hash) and role. If you sign in with Google, we receive your name and email address from Google.',
          'Profile details you choose to add: photo, bio, languages, interests, vehicle details, gallery photos and emergency contact details.',
          'Trip activity: trips you host or join, join requests, booking fee payments, chat messages, reviews, reports and SOS alerts.',
          'Location: when live tracking is on during a trip, the GPS location of the host — and of a traveller who chooses to share theirs on the way to the pickup point. Location is only collected while sharing is switched on.',
          'Device and usage data: push notification tokens, and usage analytics such as pages visited (via Google Analytics).'
        ]
      },
      {
        heading: '2. How we use it',
        bullets: [
          'To create and run your account and verify your email and phone number.',
          'To show trips, match hosts and travellers, and apply women-only and men-only trip rules.',
          'To power chat, booking fees, live trip tracking, notifications and emails.',
          'To keep the community safe — handling reports, SOS alerts and host reliability.',
          'To understand usage and improve CoRoute.'
        ]
      },
      {
        heading: '3. What other users can see',
        paragraphs: [
          'Your public profile (name, photo, city, bio, reviews, ratings and trip history) is visible to other users. Your phone number is only shared with members of a trip you are both approved on, so you can coordinate the journey. Live location is only visible to members of that trip while tracking is on.'
        ]
      },
      {
        heading: '4. Service providers we share data with',
        paragraphs: ['We do not sell your personal data. We share it only with providers that help us run CoRoute:'],
        bullets: [
          'Google — sign-in with Google, Firebase push notifications and Google Analytics.',
          '2Factor — sending phone verification codes by SMS.',
          'Resend — sending account and trip emails.',
          'OpenStreetMap / Nominatim — maps and turning place names into map locations.',
          'Our hosting provider, which stores the app’s data.'
        ]
      },
      {
        heading: '',
        paragraphs: [
          'We may also disclose information where required by law, or to protect someone’s safety — for example, sending your trip details to your emergency contact when you raise an SOS alert.'
        ]
      },
      {
        heading: '5. How long we keep it',
        paragraphs: [
          'We keep your data while your account is active. When you delete your account, we remove or anonymise your personal data, except where we must keep some records for safety, dispute resolution or legal reasons.'
        ]
      },
      {
        heading: '6. Your rights and choices',
        bullets: [
          'View and update most of your details from your profile.',
          'Turn location sharing on or off during a trip.',
          'Turn off push notifications in your device settings.',
          'Delete your account from your profile settings.',
          `Ask us to access, correct or erase your personal data, or withdraw consent, by writing to ${L.supportEmail}.`
        ]
      },
      {
        heading: '7. Security',
        paragraphs: [
          'We use encrypted connections (HTTPS), hash passwords, and limit access to personal data. No online service can be completely secure, so please use a strong password and keep it private.'
        ]
      },
      {
        heading: '8. Children',
        paragraphs: ['CoRoute is only for people aged 18 and over. We do not knowingly collect data from children.']
      },
      {
        heading: '9. Changes and contact',
        paragraphs: [
          'We will post any changes on this page with a new effective date.',
          `Questions or complaints about your data can be sent to our Grievance Officer, ${L.grievanceOfficer.name}, at ${L.grievanceOfficer.email}.`
        ]
      }
    ]
  },

  refunds: {
    title: 'Refund & Cancellation Policy',
    summary: 'How cancellations work on CoRoute, and when fees paid to CoRoute are refunded.',
    sections: [
      {
        heading: '1. Trip costs paid to the host',
        paragraphs: [
          'Trip costs — the per-person cost shown on a trip, and shared costs such as fuel, tolls or stays — are paid directly to the host or between members, not to CoRoute. Refunds of these amounts are agreed between the members of the trip. If there is a disagreement, contact us and we will help where we can.'
        ]
      },
      {
        heading: '2. Booking fees paid to CoRoute',
        paragraphs: ['The one-time booking fee you pay CoRoute for a trip is refunded in full if:'],
        bullets: [
          'the host cancels the trip;',
          'the host does not approve your request after you paid up front (for example, to message the host);',
          'the host removes you from the trip;',
          'you withdraw 48 hours or more before the scheduled departure;',
          'the host does not turn up — contact us and we will refund the fee;',
          'you were charged but your seat was not confirmed, or you were charged twice.'
        ]
      },
      {
        heading: '',
        paragraphs: [
          'Booking fees are not refunded if you withdraw less than 48 hours before departure or do not turn up. If the host approves you and you do not pay within the time shown, your seat is simply released — nothing is charged. We may refuse refunds in cases of fraud or abuse of this policy.'
        ]
      },
      {
        heading: '3. How to cancel',
        paragraphs: [
          'Travellers can withdraw from a trip from the trip page. Hosts can cancel a trip from the trip page or My Trips; all approved travellers are notified automatically.'
        ]
      },
      {
        heading: '4. Refund timelines',
        paragraphs: [
          'Eligible refunds are started within 2 working days and returned to your original payment method. Depending on your bank, the amount usually reaches your account within 5–7 working days.'
        ]
      },
      {
        heading: '5. Need help?',
        paragraphs: [`Contact us at ${L.supportEmail} with your trip name and the email address on your account.`]
      }
    ]
  }
};
