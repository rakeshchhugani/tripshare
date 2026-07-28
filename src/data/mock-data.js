import { hashPassword } from '../utils/auth.js';

const demoPasswordHash = hashPassword('demo123');

const users = [
  { id: 1, name: 'Aarav Sharma', email: 'aarav@tripshare.app', phone: '+91 9876543210', city: 'Delhi', role: 'host', rating: 4.8, verified: true, emailVerified: true, bio: 'Weekend road trip host who likes early starts and scenic breakfast stops.', passwordHash: demoPasswordHash },
  { id: 2, name: 'Sara Khan', email: 'sara@tripshare.app', phone: '+91 9988776655', city: 'Bangalore', role: 'host', rating: 4.9, verified: true, emailVerified: true, bio: 'Careful planner, women-friendly trips, and clear cost splits.', passwordHash: demoPasswordHash },
  { id: 3, name: 'Rohan Patel', email: 'rohan@tripshare.app', phone: '+91 9123456789', city: 'Pune', role: 'traveler', rating: 4.6, verified: true, emailVerified: true, bio: 'Flexible traveler who likes budget-friendly weekend plans.', passwordHash: demoPasswordHash },
  { id: 4, name: 'Meera Das', email: 'meera@tripshare.app', phone: '+91 9234567810', city: 'Delhi', role: 'traveler', rating: 4.7, verified: true, emailVerified: true, bio: 'Nature lover, light packer, and always on time for pickups.', passwordHash: demoPasswordHash }
];

const trips = [
  {
    id: 101,
    hostId: 1,
    title: 'Delhi to Rishikesh Sunrise Ride',
    origin: 'Delhi',
    destination: 'Rishikesh',
    departureDate: '2026-05-08',
    departureTime: '05:30',
    seatsTotal: 4,
    seatsLeft: 3,
    estimatedSplit: 1450,
    vibe: 'Chill',
    travelMode: 'Car',
    status: 'open',
    genderPreference: 'mix',
    description: 'Leaving early to avoid traffic. Breakfast stop near Meerut, riverside cafe by noon, and return on Sunday evening.',
    tags: ['Weekend', 'No smoking', 'Scenic'],
    meetingPoint: 'Akshardham Metro parking',
    rules: ['Be on time', 'Light luggage only', 'Respect group pace'],
    host: { id: 1, name: 'Aarav Sharma', rating: 4.8, verified: true },
    itinerary: [
      { label: 'Pickup', time: '05:30', place: 'Akshardham Metro parking' },
      { label: 'Breakfast', time: '08:00', place: 'Meerut bypass stop' },
      { label: 'Arrival', time: '12:15', place: 'Laxman Jhula area' }
    ]
  },
  {
    id: 102,
    hostId: 2,
    title: 'Bangalore to Coorg Coffee Trail',
    origin: 'Bangalore',
    destination: 'Coorg',
    departureDate: '2026-05-09',
    departureTime: '06:00',
    seatsTotal: 4,
    seatsLeft: 4,
    estimatedSplit: 1250,
    vibe: 'Scenic',
    travelMode: 'Car',
    status: 'open',
    genderPreference: 'women_only',
    description: 'Relaxed route with coffee stops, a lunch halt in Kushalnagar, and sunset at the estate stay.',
    tags: ['Backpackers', 'Coffee stops', 'No smoking'],
    meetingPoint: 'Hebbal flyover service road',
    rules: ['One backpack per person', 'No loud music requests', 'Shared breakfast stop'],
    host: { id: 2, name: 'Sara Khan', rating: 4.9, verified: true },
    itinerary: [
      { label: 'Pickup', time: '06:00', place: 'Hebbal flyover service road' },
      { label: 'Coffee stop', time: '08:20', place: 'Bidadi highway cafe' },
      { label: 'Arrival', time: '13:10', place: 'Madikeri stay' }
    ]
  },
  {
    id: 103,
    hostId: 2,
    title: 'Pune to Goa Long Weekend',
    origin: 'Pune',
    destination: 'Goa',
    departureDate: '2026-05-14',
    departureTime: '19:30',
    seatsTotal: 5,
    seatsLeft: 5,
    estimatedSplit: 2100,
    vibe: 'Flexible',
    travelMode: 'SUV',
    status: 'open',
    genderPreference: 'mix',
    description: 'Night drive with playlist rotation, one dinner halt, and a South Goa stay for a slower trip.',
    tags: ['Music', 'Beach stay', 'Flexible plan'],
    meetingPoint: 'Wakad bridge pickup lane',
    rules: ['Share fuel and tolls', 'No last-minute cancellations', 'Keep the car tidy'],
    host: { id: 2, name: 'Sara Khan', rating: 4.9, verified: true },
    itinerary: [
      { label: 'Pickup', time: '19:30', place: 'Wakad bridge pickup lane' },
      { label: 'Dinner stop', time: '22:15', place: 'Kolhapur food plaza' },
      { label: 'Arrival', time: '07:00', place: 'South Goa villa' }
    ]
  }
];

const requests = [
  { id: 1001, tripId: 101, travelerId: 4, travelerName: 'Meera Das', intro: 'I am flexible on pickup and happy with early starts.', pickupPreference: 'Akshardham works for me', status: 'approved', createdAt: '2026-04-29T10:00:00Z' },
  { id: 1002, tripId: 101, travelerId: 3, travelerName: 'Rohan Patel', intro: 'Looking for a budget weekend and okay sharing fuel and tolls.', pickupPreference: 'Can meet near Noida gate', status: 'pending', createdAt: '2026-04-29T15:00:00Z' },
  { id: 1003, tripId: 102, travelerId: 4, travelerName: 'Meera Das', intro: 'Would love a scenic trip and coffee stops.', pickupPreference: 'Hebbal is ideal', status: 'pending', createdAt: '2026-04-30T07:30:00Z' }
];

const expenses = [
  { id: 2001, tripId: 101, expenseType: 'Fuel', amount: 3200, notes: 'Full tank Delhi to Rishikesh return', paidBy: 1, createdAt: '2026-05-08T06:00:00Z', shares: [
    { userId: 1, amount: 1067, status: 'self' }, { userId: 4, amount: 1067, status: 'pending' }, { userId: 3, amount: 1066, status: 'settled' }
  ] },
  { id: 2002, tripId: 101, expenseType: 'Tolls', amount: 380, notes: 'NH58 toll plazas both ways', paidBy: 1, createdAt: '2026-05-08T06:30:00Z', shares: [
    { userId: 1, amount: 127, status: 'self' }, { userId: 4, amount: 127, status: 'pending' }, { userId: 3, amount: 126, status: 'pending' }
  ] },
  { id: 2003, tripId: 101, expenseType: 'Food', amount: 640, notes: 'Breakfast stop near Meerut', paidBy: 4, createdAt: '2026-05-08T08:15:00Z', shares: [
    { userId: 4, amount: 213, status: 'self' }, { userId: 1, amount: 213, status: 'pending_confirmation' }, { userId: 3, amount: 214, status: 'pending' }
  ] }
];

const messages = [
  { id: 5001, tripId: 101, senderId: 1, senderName: 'Aarav Sharma', message: 'Please keep luggage light so everyone stays comfortable.', createdAt: '2026-04-29T11:00:00Z' },
  { id: 5002, tripId: 101, senderId: 4, senderName: 'Meera Das', message: 'Sounds good, I only have one backpack.', createdAt: '2026-04-29T11:05:00Z' },
  { id: 5003, tripId: 101, senderId: 3, senderName: 'Rohan Patel', message: 'Can we stop for breakfast before 8 if possible?', createdAt: '2026-04-29T11:08:00Z' }
];

const reviews = [];

const categories = {
  travelModes: ['Car', 'SUV', 'Bike convoy', 'Train meet-up'],
  vibes: ['Chill', 'Scenic', 'Adventure', 'Flexible', 'Fast'],
  preferences: ['No smoking', 'Women-friendly', 'Budget', 'Music', 'Backpackers']
};

export function createMockStore() {
  return {
    users: structuredClone(users),
    trips: structuredClone(trips),
    requests: structuredClone(requests),
    expenses: structuredClone(expenses),
    messages: structuredClone(messages),
    reviews: structuredClone(reviews),
    categories: structuredClone(categories)
  };
}
