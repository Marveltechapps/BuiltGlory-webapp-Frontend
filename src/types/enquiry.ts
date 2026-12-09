import type { Visit } from './visit';
import type { AssignedAdvisor } from './property';

export type EnquiryStatus = 'new' | 'responded' | 'visit_scheduled' | 'negotiating' | 'closed';
export type PreferredContact = 'phone' | 'whatsapp' | 'email';
export type InterestType = 'schedule_visit' | 'price_negotiation' | 'more_details';
export type PreferredVisitTime = 'tomorrow_morning' | 'tomorrow_afternoon' | 'this_weekend_morning' | 'this_weekend_afternoon' | 'custom';
export type NriPlan = 'self' | 'maintain';

/** NRI purchase plan stored on the enquiry (`nri` on create, `PATCH /me/buy-enquiries/:id/nri` to change it). */
export interface EnquiryNri {
  plan: NriPlan;
  country?: string;
  services?: string[];
  planUpdatedAt?: string;
}

/** Sales deal linked to an enquiry (salesDeals schema, returned inside the enriched enquiry). */
export interface LinkedDeal {
  _id: string;
  referenceId?: string;
  stage?: string;
  financials?: { offeredPrice?: number; agreedPrice?: number; tokenAmount?: number; tokenPaid?: boolean; paymentType?: 'full' | 'stage' | null; totalPaid?: number };
  /** Free-form workflow data the admin dashboard keeps on the deal; `workflow.registration` is the sub-registrar appointment. */
  documentation?: { workflow?: { registration?: { date?: string; office?: string; sub?: string; done?: boolean } } } & Record<string, unknown>;
  propertySnapshot?: { title?: string; price?: number; type?: string; location?: string };
  closedAt?: string;
  updatedAt?: string;
  createdAt?: string;
}

/** `GET /api/v1/me/buy-enquiries` items — buyEnquiries/service.js `enrich()`. */
export interface BuyEnquiry {
  _id: string;
  referenceId: string;
  buyerId: string;
  propertyId: string;
  propertySnapshot?: { title?: string; price?: number; type?: string; location?: string; city?: string; coverPhoto?: string | null };
  buyerSnapshot?: { name?: string; phone?: string; email?: string; userType?: string };
  enquiryTypes?: string[];
  nri?: EnquiryNri | null;
  assignedAdvisor?: AssignedAdvisor | null;
  preferredContact: PreferredContact;
  interestType: InterestType;
  preferredVisitTime?: PreferredVisitTime | null;
  preferredVisitDate?: string | null;
  preferredVisitTimeSlot?: string | null;
  additionalMessage?: string | null;
  status: EnquiryStatus;
  customerStage?: string | null;
  customerStageLabel?: string | null;
  visits?: Visit[];
  deal?: LinkedDeal | null;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** `GET /me/deals` row. Progress and labels come from the API, shared with the customer app. */
export interface CustomerDeal {
  side: 'buyer' | 'seller';
  id: string;
  title: string;
  price: number | null;
  coverPhoto?: string | null;
  stage: string;
  stageLabel: string;
  progressPercent: number;
  enquiryId: string | null;
  sellRequestId: string | null;
  updatedAt: string | null;
}

export interface CreateEnquiryPayload {
  propertyId: string;
  /** Free-form tags (≤ 80 chars each) — carries the design's Interest / Budget / Planning-to-buy picks. */
  enquiryTypes?: string[];
  nri?: { plan: NriPlan; country?: string; services?: string[] };
  preferredContact: PreferredContact;
  interestType: InterestType;
  preferredVisitTime?: PreferredVisitTime | null;
  preferredVisitDate?: string | null;
  preferredVisitTimeSlot?: string | null;
  additionalMessage?: string | null;
  /** Contact email for this enquiry only; defaults to the account email. */
  contactEmail?: string | null;
}
