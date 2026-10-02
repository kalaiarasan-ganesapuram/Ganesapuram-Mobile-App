import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// EXPO_PUBLIC_API_URL points a dev build at a local server; release builds
// leave it unset and use the deployed one.
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://ganesapuram-mobile-app-server.vercel.app/';

const api = axios.create({ baseURL: BASE_URL, timeout: 15000 });

// OTP
export async function requestOtp(email: string) {
  const res = await api.post('/api/member/request-otp', { email });
  return res.data;
}

export async function verifyOtp(email: string, otp: string, token: string) {
  const res = await api.post('/api/member/verify-otp', { email, otp, token });
  return res.data;
}

// Members
export async function fetchMemberList() {
  const res = await api.get('/api/member/list');
  return res.data;
}

// Weather
export async function fetchWeather(lat?: number, lon?: number) {
  const params: Record<string, string> = {};
  if (lat !== undefined && lon !== undefined) {
    params.lat = String(lat);
    params.lon = String(lon);
  }
  const res = await api.get('/api/weather', { params });
  return res.data;
}

// Thirukural
export async function fetchKural() {
  const res = await api.get('/api/kural');
  return res.data;
}

// Push notifications
export async function registerPushToken(memberId: string, expoPushToken: string) {
  const res = await api.post('/api/member/push-token', { memberId, expoPushToken });
  return res.data;
}

export async function clearPushToken(memberId: string) {
  try {
    await api.delete('/api/member/push-token', { data: { memberId } });
  } catch {
    // best-effort; logout must not block
  }
}

// Online presence heartbeat — fire-and-forget, must never break the app
export async function sendHeartbeat(memberId: string) {
  try {
    await api.post('/api/member/heartbeat', { memberId });
  } catch {
    // silent — presence is best-effort
  }
}

// Refresh member profile (already logged in)
export async function refreshMemberProfile(memberId: string, email: string) {
  const res = await api.get('/api/member/profile', { params: { memberId, email } });
  return res.data;
}

// Session check — single device enforcement
export async function checkSession(memberId: string, sessionToken: string) {
  const res = await api.get('/api/member/session-check', { params: { memberId, sessionToken } });
  return res.data as { valid: boolean };
}

// ── Community: events, calendar, news, trips ─────────────────────────────────

// Certificates and tickets are Visualforce pages rendered as PDF on the public
// site. Both are guest-readable by record id, so the app links straight to them
// rather than re-implementing the document.
const SITE_URL = 'https://kalaiarasan-dev-ed.develop.my.site.com/upr/apex';

// Takes a CompetitionMember__c id — the same page serves prize winners and
// participants, styled by Prize__c.
export function certificateUrl(competitionMemberId: string) {
  return `${SITE_URL}/eventCertificate?id=${competitionMemberId}`;
}

// Takes a TripMember__c id.
export function tripTicketUrl(tripMemberId: string) {
  return `${SITE_URL}/tripTicket?id=${tripMemberId}`;
}

// Event and member photos are both ContentVersions behind the same proxy.
// BASE_URL carries a trailing slash, which axios normalises but string
// concatenation does not — the resulting // makes the host answer 308.
export function imageUrl(versionId: string) {
  return `${BASE_URL.replace(/\/+$/, '')}/api/member/image/${versionId}`;
}

export async function fetchEvents(tripsOnly = false) {
  const res = await api.get('/api/community/events', {
    params: tripsOnly ? { trip: 'true' } : {},
  });
  return res.data;
}

export async function fetchEventDetail(eventId: string) {
  const res = await api.get(`/api/community/events/${eventId}`);
  return res.data;
}

export async function fetchTodaysBirthdays() {
  const res = await api.get('/api/community/birthdays/today');
  return res.data;
}

export async function fetchCalendar() {
  const res = await api.get('/api/community/calendar');
  return res.data;
}

export async function fetchNews() {
  const res = await api.get('/api/community/news');
  return res.data;
}

export async function fetchTrip(eventId: string) {
  const res = await api.get(`/api/community/trip/${eventId}`);
  return res.data;
}

export async function registerTripMember(
  eventId: string,
  payload: { name: string; mobile: string; email?: string },
) {
  const res = await api.post(`/api/community/trip/${eventId}/register`, payload);
  return res.data;
}

// ── Blue Moon ────────────────────────────────────────────────────────────────

// Identifies the signed-in member to the server. Read straight from storage
// (same keys as AuthContext) so these calls work from any screen. Guests send
// nothing and get the public view.
async function sessionHeaders(): Promise<Record<string, string>> {
  try {
    const [[, session], [, token]] = await AsyncStorage.multiGet(['upr_member_session', 'upr_session_token']);
    const id = session ? JSON.parse(session)?.id : null;
    return id && token ? { 'x-member-id': id, 'x-session-token': token } : {};
  } catch {
    return {};
  }
}

const authed = async () => ({ headers: await sessionHeaders() });

export type BookingStatus = 'Pending Acceptance' | 'Accepted' | 'Rejected' | 'Cancelled';

export interface BillingReceipt {
  id: string; number: string; amount: number; date: string | null; mode: string | null;
  reference: string | null; notes: string | null; receivedBy: string | null; emailed: boolean; url: string;
}
// status 'Draft' = advance taken before acceptance: no invoice number or PDF yet.
export interface Billing {
  invoiceId: string; invoiceNumber: string | null; status: 'Draft' | 'Issued' | string;
  invoiceDate: string | null;
  subTotal: number; gstAmount: number; total: number; paid: number; balance: number;
  paymentStatus: 'Paid' | 'Partially Paid' | 'Unpaid' | string;
  emailed: boolean; invoiceUrl: string | null; receipts: BillingReceipt[];
}
export interface PriceLine {
  id: string; name: string; description: string | null; price: number; quantity: number;
  gstApplicable: boolean; gstPercent: number; gstAmount: number; total: number; order: number | null;
}
export interface TripInfo {
  id: string; name: string; nameEnglish: string | null; date: string | null;
  destination: string | null; venue: string | null; departureTime: string | null; returnTime: string | null;
  eventCode: string | null; organizer: string | null; totalSeats: number | null; isActive: boolean;
  priceTemplate: { id: string; name: string | null } | null;
}
export interface BlueMoonTrip extends TripInfo {
  registrations: number; accepted: number; pending: number; rejected: number; cancelled: number;
  seatsLeft: number | null; closed: boolean;
  price: { subTotal: number; gstAmount: number; total: number; lines: PriceLine[] };
}
// Private fields are present only for the viewer's household or for admins.
export interface RosterEntry {
  id: string; name: string; status: string; isMine: boolean; isSelf: boolean; isMember: boolean;
  mobile?: string | null; email?: string | null; age?: number | null; gender?: string | null;
  emergencyContact?: string | null; source?: string | null; registeredBy?: string | null;
  acceptedBy?: string | null; ticketUrl?: string | null; billing?: Billing | null;
}
export interface Collection {
  invoiced: number; collected: number; outstanding: number; advances: number;
  invoices: number; awaitingInvoice: number;
}
export interface Booking {
  id: string; name: string; status: string; isSelf: boolean; registeredBy: string | null; bookedByMe: boolean;
  mobile: string | null; email: string | null; age: number | null; gender: string | null;
  emergencyContact: string | null;
  tripId: string; tripName: string | null; tripDate: string | null; destination: string | null;
  ticketUrl: string | null; billing: Billing | null;
}
export interface BookingInput {
  name: string; mobile?: string; email?: string; age?: number | null; gender?: string | null; emergencyContact?: string;
}
export interface ReceiptInput {
  amount: number; paymentMode: string; paymentDate: string; referenceNo?: string; notes?: string;
}
export interface TripInput {
  name?: string; nameEnglish?: string; date?: string; destination?: string; venue?: string;
  departureTime?: string; returnTime?: string; totalSeats?: number | null; eventCode?: string;
  isActive?: boolean; priceTemplateId?: string | null;
}
export interface LineInput {
  name: string; price: number; quantity: number; gstApplicable: boolean; gstPercent?: number | null;
  order?: number | null; description?: string;
}

// Trips open on Blue Moon right now (Event__c.IsActiveTrip__c), soonest first.
export async function fetchActiveTrips() {
  const res = await api.get('/api/bluemoon/trips');
  return res.data as {
    success: boolean;
    trips: { id: string; name: string; nameEnglish: string | null; date: string | null; destination: string | null }[];
  };
}

export async function fetchBlueMoonTrip(tripId: string) {
  const res = await api.get(`/api/bluemoon/trips/${tripId}`, await authed());
  return res.data as {
    success: boolean; trip: BlueMoonTrip; roster: RosterEntry[];
    collection: Collection | null; viewer: { id: string; isAdmin: boolean; age: number | null } | null;
  };
}

export async function registerBlueMoon(
  tripId: string,
  payload: {
    forSelf: boolean; name?: string; mobile?: string; email?: string;
    age?: number | null; gender?: string | null; emergencyContact?: string;
  },
) {
  const res = await api.post(`/api/bluemoon/trips/${tripId}/register`, payload, await authed());
  return res.data;
}

export async function fetchMyBookings() {
  const res = await api.get('/api/bluemoon/my-bookings', await authed());
  return res.data as { success: boolean; bookings: Booking[] };
}

// Members may edit their own pending bookings; admins any booking.
export async function updateBooking(tripMemberId: string, payload: BookingInput) {
  const res = await api.patch(`/api/bluemoon/bookings/${tripMemberId}`, payload, await authed());
  return res.data;
}

// ── Blue Moon admin ──────────────────────────────────────────────────────────

export async function setBookingStatus(tripMemberId: string, status: 'Accepted' | 'Rejected' | 'Cancelled') {
  const res = await api.post(`/api/bluemoon/admin/members/${tripMemberId}/status`, { status }, await authed());
  return res.data;
}

// Records a payment for a booking — an advance before acceptance or any later
// payment — and emails the receipt straight away.
export async function addPayment(tripMemberId: string, payload: ReceiptInput) {
  const res = await api.post(`/api/bluemoon/admin/members/${tripMemberId}/receipts`, payload, await authed());
  return res.data as { success: boolean; id: string; emailed: boolean; message?: string };
}

export async function updateReceipt(receiptId: string, payload: ReceiptInput) {
  const res = await api.patch(`/api/bluemoon/admin/receipts/${receiptId}`, payload, await authed());
  return res.data;
}

// Only for receipts not yet emailed; the server refuses otherwise.
export async function deleteReceipt(receiptId: string) {
  const res = await api.delete(`/api/bluemoon/admin/receipts/${receiptId}`, await authed());
  return res.data;
}

// Emails an issued invoice or a receipt again, now.
export async function resendDocument(recordId: string) {
  const res = await api.post(`/api/bluemoon/admin/send/${recordId}`, {}, await authed());
  return res.data;
}

export async function fetchAdminTrips() {
  const res = await api.get('/api/bluemoon/admin/trips', await authed());
  return res.data as {
    success: boolean;
    trips: (TripInfo & { total: number })[];
    templates: { id: string; name: string; isDefault: boolean }[];
  };
}

export async function createTrip(payload: TripInput) {
  const res = await api.post('/api/bluemoon/admin/trips', payload, await authed());
  return res.data as { success: boolean; id: string; message?: string };
}

export async function updateTrip(tripId: string, payload: TripInput) {
  const res = await api.patch(`/api/bluemoon/admin/trips/${tripId}`, payload, await authed());
  return res.data;
}

export async function addPriceLine(tripId: string, payload: LineInput) {
  const res = await api.post(`/api/bluemoon/admin/trips/${tripId}/lines`, payload, await authed());
  return res.data;
}

export async function updatePriceLine(lineId: string, payload: LineInput) {
  const res = await api.patch(`/api/bluemoon/admin/lines/${lineId}`, payload, await authed());
  return res.data;
}

export async function deletePriceLine(lineId: string) {
  const res = await api.delete(`/api/bluemoon/admin/lines/${lineId}`, await authed());
  return res.data;
}

// ── Quiz ─────────────────────────────────────────────────────────────────────

export async function quizLogin(userId: string, loginCode: string) {
  const res = await api.post('/api/quiz/login', { userId, loginCode });
  return res.data;
}

export async function registerQuizUser(name: string, email: string) {
  const res = await api.post('/api/quiz/register', { name, email });
  return res.data;
}

export async function fetchQuizResults(quizId: string) {
  const res = await api.get(`/api/quiz/${quizId}/results`);
  return res.data;
}

export async function fetchQuizQuestions(quizId: string) {
  const res = await api.get(`/api/quiz/${quizId}/questions`);
  return res.data;
}

export async function submitQuiz(
  memberId: string,
  answers: Record<string, string>,
  warningCount: number,
) {
  const res = await api.post('/api/quiz/submit', { memberId, answers, warningCount });
  return res.data;
}

// Fire-and-forget: a lost warning must not interrupt the quiz.
export async function reportQuizWarning(memberId: string) {
  try {
    await api.post('/api/quiz/warning', { memberId });
  } catch {
    // ignored
  }
}

export async function fetchAnswerSheet(memberId: string) {
  const res = await api.get(`/api/quiz/answersheet/${memberId}`);
  return res.data;
}

// Error logging — fire-and-forget, silently ignores failures
export async function logError(name: string, description: string, memberId?: string | null) {
  try {
    await api.post('/api/member/error-log', { name, description, memberId: memberId ?? null });
  } catch {
    // logging must never break the app
  }
}
