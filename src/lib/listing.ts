// Display helpers for a seller's listing (sell request), shared by My Listings, Listing Status and Sold.
import type { SellRequest } from '../types/sellRequest';
import { typeLabel } from './catalog';

export const listingArea = (r: SellRequest) => {
  const s = r.specifications ?? {};
  const a = s.builtUpArea || s.plotArea || s.area;
  return a ? `${Number(a).toLocaleString('en-IN')} sq.ft` : null;
};

export const listingConfig = (r: SellRequest) => {
  const bhk = r.specifications?.bhk;
  if (bhk) return /bhk|studio/i.test(String(bhk)) ? String(bhk) : `${bhk} BHK`;
  return r.specifications?.subType || null;
};

/** 1 → "1st", 12 → "12th", 23 → "23rd". */
export const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
};

/** "7th of 12"; a floor that is not a plain number ("Ground") stays as written. */
export const listingFloor = (r: SellRequest) => {
  const { floor, totalFloors } = r.specifications ?? {};
  if (floor === null || floor === undefined || floor === '') return null;
  const n = Number(floor);
  const label = Number.isInteger(n) && n > 0 ? ordinal(n) : n === 0 ? 'Ground' : String(floor);
  return totalFloors ? `${label} of ${totalFloors}` : label;
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft', new: 'Submitted', under_review: 'Under review', accepted: 'Accepted', approved: 'Approved', active: 'Live',
  negotiating: 'Live, in negotiation', paused: 'Withdrawn', sold: 'Sold', rejected: 'Rejected', changes_requested: 'Changes requested',
};
const STAGE_LABELS: Record<string, string> = {
  pending_review: 'In review', site_inspection: 'Site inspection', valuation: 'Valuation', negotiation: 'Negotiation', token_to_seller: 'Token payment',
  documentation: 'Documentation', seller_payout: 'Payout', acquired: 'Sale complete', rejected: 'Rejected', on_hold: 'On hold',
};
const readable = (s: string) => s.split('_').join(' ').replace(/^./, (c) => c.toUpperCase());

/** Seller-facing words for a sell request status; a status added later still reads as words. */
export const listingStatusLabel = (status: string) => STATUS_LABELS[status] ?? readable(status);
/** Seller-facing words for the acquisition stage. */
export const acquisitionStageLabel = (stage: string) => STAGE_LABELS[stage] ?? readable(stage);

export const listingChips = (r: SellRequest) =>
  [typeLabel(r.propertyType), listingConfig(r), listingArea(r), r.specifications?.facing ? `${r.specifications.facing} facing` : null].filter(Boolean) as string[];

export const daysBetween = (a?: string | null, b?: string | null) =>
  (a && b ? Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000)) : null);
