// Maps backend workflow state onto the step pipelines drawn in the design.
// Enquiry: buyEnquiries.status + linked visits + linked salesDeal.stage.
// Listing: sellRequests.status + acquisition.stage (from /me/sell-requests/:id/activity).
import type { BuyEnquiry } from '../types/enquiry';
import type { SellRequest, SellerActivity } from '../types/sellRequest';
import type { Visit } from '../types/visit';
import { dateTime, longDate, shortDate } from './format';

import type { Tone } from '../components/ui/Tag';

/**
 * 10-step buyer pipeline. The current index matches `buyerStepIndex` in
 * BG-Service `customerProgress.service.js` (0 submitted … 9 completed).
 * `act` is the buyer's action while that step is current.
 */
export interface EnqStep { t: string; note: string; act: string | null; icon: string; badge: string; tone: Tone }
export const ENQ_STEPS: EnqStep[] = [
  { t: 'Enquiry Submitted', note: 'We received your enquiry', act: null, icon: 'send', badge: 'submitted', tone: 'amber' },
  { t: 'Verification Call', note: 'Advisor will call you to verify', act: 'Request Callback', icon: 'phone-call', badge: 'verification', tone: 'amber' },
  { t: 'Visit Scheduled', note: 'Site visit with your Builtglory advisor', act: 'Schedule Visit', icon: 'calendar', badge: 'visit scheduled', tone: 'brand' },
  { t: 'Deal Confirmed', note: 'Price agreed with Builtglory', act: 'Review Offer', icon: 'handshake', badge: 'deal', tone: 'brand' },
  { t: 'Documents Shared', note: 'Property documents from your advisor', act: null, icon: 'paperclip', badge: 'documents', tone: 'brand' },
  { t: 'KYC Verified', note: 'Aadhaar & PAN verified', act: 'Complete KYC', icon: 'shield-check', badge: 'kyc', tone: 'green' },
  { t: 'Token Payment', note: 'Booking amount to block the property', act: 'Pay Token Amount', icon: 'wallet', badge: 'token', tone: 'green' },
  { t: 'Payment Method', note: 'Full payment or stage payments', act: null, icon: 'landmark', badge: 'payment', tone: 'brand' },
  { t: 'Registration', note: 'Sub-registrar appointment & sale deed', act: 'View Appointment', icon: 'file-text', badge: 'registration', tone: 'brand' },
  { t: 'Completed', note: 'Property handed over', act: null, icon: 'circle-check', badge: 'completed', tone: 'green' },
];
export const ENQ_LAST = ENQ_STEPS.length - 1;

export type StepVisual = 'done' | 'current' | 'pending' | 'rejected' | 'failed';

export const activeVisits = (visits: Visit[] = []) => visits.filter((v) => !['cancelled', 'missed'].includes(v.status));

export const nextVisit = (e: BuyEnquiry) => {
  const list = activeVisits(e.visits).filter((v) => v.status !== 'completed');
  return [...list].sort((a, b) => new Date(a.visitDate).getTime() - new Date(b.visitDate).getTime())[0];
};

export type EnquiryGroup = 'active' | 'completed' | 'cancelled';

export const enquiryGroup = (e: BuyEnquiry): EnquiryGroup => {
  if (e.deal?.stage === 'closed') return 'completed';
  if (e.status === 'closed') return e.deal ? 'completed' : 'cancelled';
  return 'active';
};

export const tokenPaid = (e: BuyEnquiry) => Boolean(e.deal?.financials?.tokenPaid);
export const registrationOf = (e: BuyEnquiry) => e.deal?.documentation?.workflow?.registration ?? null;

/**
 * Index of the step in progress. Same rules as the API's `buyerStepIndex`
 * (`customerProgress.service.js`): a new enquiry is on Verification Call,
 * a responded enquiry is on Visit Scheduled, and a closed deal is Completed.
 */
export const enquiryStepIndex = (e: BuyEnquiry, kycVerified: boolean) => {
  const status = e.status;
  const stage = e.deal?.stage;
  if (stage === 'closed' || (status === 'closed' && e.deal)) return ENQ_LAST;
  if (stage === 'lost') return 3;
  if (stage === 'documentation') return 8;
  if (stage === 'full_payment' || stage === 'stage_payment' || stage === 'interior_design') return 7;
  if (stage === 'token_payment') return kycVerified ? 6 : 5;
  if (stage === 'negotiation' || stage === 're_engagement' || status === 'negotiating') return 3;
  if (activeVisits(e.visits).length || status === 'visit_scheduled' || status === 'responded' || stage === 'active_leads' || stage === 'site_visits') return 2;
  return 1;
};

/** Same fraction the deals API uses: `round(step / 10 * 100)`, 100 when closed. */
export const enquiryProgressPercent = (e: BuyEnquiry, kycVerified: boolean) => {
  if (enquiryGroup(e) === 'completed') return 100;
  return Math.round((enquiryStepIndex(e, kycVerified) / ENQ_STEPS.length) * 100);
};

export const enquiryStepVisual = (index: number, current: number, opts: { cancelled: boolean; completed: boolean; kycRejected: boolean; lost: boolean }): StepVisual => {
  if (opts.completed) return 'done';
  if (index < current) return 'done';
  if (index === current) {
    if (opts.cancelled || opts.lost) return 'rejected';
    if (opts.kycRejected && index === 5) return 'failed';
    return 'current';
  }
  return 'pending';
};

/** Timestamp / detail lines taken from the enquiry, visit, and deal records. */
export const enquiryStepNotes = (e: BuyEnquiry): Record<number, { at?: string; note?: string }> => {
  const v = nextVisit(e) ?? activeVisits(e.visits).find((x) => x.status === 'completed');
  const reg = registrationOf(e);
  const agreed = e.deal?.financials?.agreedPrice ?? e.deal?.financials?.offeredPrice;
  const pay = e.deal?.financials?.paymentType;
  return {
    0: { at: dateTime(e.submittedAt || e.createdAt) },
    2: v ? { at: `${shortDate(v.visitDate)} · ${v.visitTime ?? ''}`.trim(), note: v.status === 'completed' ? 'Visit completed' : undefined } : {},
    3: {
      ...(agreed ? { note: `Agreed at ₹ ${agreed.toLocaleString('en-IN')}` } : {}),
      ...(e.deal?.createdAt ? { at: dateTime(e.deal.createdAt) } : {}),
    },
    6: e.deal?.financials?.tokenAmount && tokenPaid(e) ? { note: `₹ ${e.deal.financials.tokenAmount.toLocaleString('en-IN')} paid` } : {},
    7: pay ? { note: pay === 'full' ? 'Full payment' : 'Stage payments' } : {},
    8: reg?.date ? { note: [reg.office, reg.sub].filter(Boolean).join(' · ') || undefined, at: shortDate(reg.date) } : {},
    9: e.deal?.closedAt ? { at: dateTime(e.deal.closedAt) } : {},
  };
};

export const enquiryBadge = (e: BuyEnquiry, kycVerified = false): { label: string; tone: Tone } => {
  const g = enquiryGroup(e);
  if (g === 'completed') return { label: 'completed', tone: 'green' };
  if (g === 'cancelled') return { label: 'cancelled', tone: 'rose' };
  const s = ENQ_STEPS[enquiryStepIndex(e, kycVerified)]!;
  return { label: s.badge, tone: s.tone };
};

export const enquiryNote = (e: BuyEnquiry, kycVerified = false) => {
  const g = enquiryGroup(e);
  if (g === 'completed') return 'Enquiry completed — property registered';
  if (g === 'cancelled') return 'Enquiry cancelled';
  const i = enquiryStepIndex(e, kycVerified);
  const v = nextVisit(e);
  if (i === 2 && v) return `Visit on ${shortDate(v.visitDate)}${v.visitTime ? ` ${v.visitTime}` : ''}`;
  if (i === 1) return 'Awaiting callback from advisor';
  if (e.deal?.stage === 'lost') return 'This deal was marked lost';
  return `Next: ${ENQ_STEPS[i]?.act ?? ENQ_STEPS[i]?.t}`;
};

export const LISTING_STEPS: Array<{ t: string; note: string }> = [
  { t: 'Submitted', note: 'Listing details received' },
  { t: 'Verification Call', note: 'Advisor confirms your listing' },
  { t: 'Document Verification', note: 'Ownership documents checked' },
  { t: 'Site Inspection', note: 'Inspected by field team' },
  { t: 'Legal Verification', note: 'Title & encumbrance checks' },
  { t: 'Offer Preparation', note: 'Builtglory prepares your offer' },
  { t: 'Offer Sent', note: 'Review & respond to the offer' },
  { t: 'Negotiation', note: 'Counter-offers, if any' },
  { t: 'Deal Confirmation', note: 'Both parties confirm terms' },
  { t: 'Term Sheet', note: 'Binding term sheet generated' },
  { t: 'Registration', note: 'Document checks & registration' },
  { t: 'Sale Complete', note: 'Funds released, handover done' },
];

const sellerDecision = (a?: SellerActivity | null) => a?.acquisition?.negotiation?.sellerDecision?.decision;
const SELLER_ANSWERED = ['seller_accepted', 'seller_countered', 'seller_rejected'];
const CONFIRMED_ACQUISITION_STAGES = ['token_to_seller', 'documentation', 'seller_payout', 'acquired'];

/** Builtglory moved the acquisition past negotiation. Only then are bank, payout and registration steps open. */
export const dealConfirmed = (a?: SellerActivity | null) => CONFIRMED_ACQUISITION_STAGES.includes(a?.acquisition?.stage ?? '');

/** The seller accepted Builtglory's current offer (Builtglory may not have confirmed the deal yet). */
export const sellerAgreed = (a?: SellerActivity | null) =>
  Boolean(a && (sellerDecision(a) === 'accepted' || a.acquisition?.negotiation?.status === 'seller_accepted'));

export const offerAccepted = (a?: SellerActivity | null) => sellerAgreed(a) || dealConfirmed(a);

/** The seller already answered the current offer (accepted, countered or declined). */
const offerAnswered = (a?: SellerActivity | null) =>
  Boolean(a && (SELLER_ANSWERED.includes(a.offer?.status ?? '') || SELLER_ANSWERED.includes(a.acquisition?.negotiation?.status ?? '')
    || ['accepted', 'countered', 'rejected'].includes(sellerDecision(a) ?? '')));

export const listingSold = (sr: SellRequest, a?: SellerActivity | null) => sr.status === 'sold' || a?.acquisition?.stage === 'acquired';

/** Index of the listing step in progress (LISTING_STEPS.length when sold). */
const LISTING_STAGE_STEP: Record<string, number> = {
  pending_review: 2,
  site_inspection: 3,
  valuation: 5,
  negotiation: 6,
  token_to_seller: 8,
  documentation: 9,
  seller_payout: 10,
  acquired: 11,
};

/** Dates recorded on the sell request and acquisition stage history. No estimated dates. */
export const listingStepTimes = (a?: SellerActivity | null): Record<number, string> => {
  const out: Record<number, string> = {};
  const submitted = a?.sellRequest.submittedAt;
  if (submitted) out[0] = longDate(submitted);
  for (const entry of a?.acquisition?.stageHistory ?? []) {
    const step = entry.to ? LISTING_STAGE_STEP[entry.to] : undefined;
    if (step !== undefined && entry.changedAt) out[step] = longDate(entry.changedAt);
  }
  return out;
};

export const listingStepVisual = (index: number, current: number, sr: SellRequest): StepVisual => {
  const blocked = sr.status === 'rejected' || sr.status === 'changes_requested';
  if (listingSold(sr)) {
    return 'done';
  }
  if (blocked) {
    if (index < 2) return 'done';
    if (index === 2) return sr.status === 'rejected' ? 'rejected' : 'failed';
    return 'pending';
  }
  if (current >= LISTING_STEPS.length || index < current) return 'done';
  if (index === current) return 'current';
  return 'pending';
};

export const listingStepIndex = (sr: SellRequest, a?: SellerActivity | null) => {
  const stage = a?.acquisition?.stage;
  if (listingSold(sr, a)) return LISTING_STEPS.length;
  if (sr.status === 'draft') return 0;
  if (sr.status === 'rejected' || sr.status === 'changes_requested') return 2;
  if (stage === 'seller_payout') return 10;
  if (stage === 'documentation') return 9;
  if (stage === 'token_to_seller') return 8;
  if (stage === 'negotiation' || stage === 'valuation') return !a?.offer ? 5 : offerAnswered(a) ? 7 : 6;
  if (stage === 'site_inspection') return 3;
  if (sr.status === 'under_review' || stage === 'pending_review') return 2;
  if (['accepted', 'approved', 'active', 'negotiating'].includes(sr.status)) return 4;
  return 1;
};

/** My Listings tabs: `upcoming` = submitted and still in verification, `active` = live on the marketplace. */
export type ListingGroup = 'active' | 'upcoming' | 'sold' | 'withdrawn' | 'draft';
export const listingGroup = (sr: SellRequest): ListingGroup => {
  if (sr.status === 'sold') return 'sold';
  if (sr.status === 'paused' || sr.status === 'rejected') return 'withdrawn';
  if (sr.status === 'draft') return 'draft';
  if (sr.status === 'active' || sr.status === 'negotiating') return 'active';
  return 'upcoming';
};

/** A draft the seller deleted from My Listings (withdrawn before it was ever submitted). */
export const isDiscardedDraft = (sr: SellRequest) => sr.status === 'paused' && !sr.submittedAt;

/** Seller-side deal screen for a listing whose offer was accepted. */
export const sellerDealRoute = (id: string, a: SellerActivity) => {
  const stage = a.acquisition?.stage;
  if (listingSold(a.sellRequest, a)) return { href: `/listings/${id}/sold`, badge: 'Completed' };
  if (stage === 'seller_payout') return { href: `/listings/${id}/registration`, badge: 'Registration' };
  if (stage === 'documentation') return { href: `/listings/${id}/payment-schedule`, badge: 'Payment Schedule' };
  if (!dealConfirmed(a)) return { href: `/listings/${id}/offer`, badge: 'Offer' };
  return { href: `/listings/${id}/deal-confirmed`, badge: 'Deal Confirmed' };
};
