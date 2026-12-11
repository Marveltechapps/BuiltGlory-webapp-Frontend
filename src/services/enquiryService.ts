import { apiGet, apiList, apiSend } from './api';
import type { BuyEnquiry, BuyerDealDetail, CreateEnquiryPayload, CustomerDeal, NriPlan } from '../types/enquiry';

/** POST /buy-enquiries */
export function createEnquiry(payload: CreateEnquiryPayload) {
  return apiSend<BuyEnquiry>('POST', '/buy-enquiries', payload);
}

/** GET /me/buy-enquiries — each item is enriched with its linked `visits` and `deal`. */
export function listMyEnquiries(query: { propertyId?: string; limit?: number; page?: number } = {}, signal?: AbortSignal) {
  return apiList<BuyEnquiry>('/me/buy-enquiries', { limit: 100, sort: 'newest', ...query }, signal);
}

/** GET /me/buy-enquiries/:enquiryId */
export function getEnquiry(enquiryId: string, signal?: AbortSignal) {
  return apiGet<BuyEnquiry>(`/me/buy-enquiries/${encodeURIComponent(enquiryId)}`, undefined, signal);
}

/** GET /me/deals — buyer and seller deals with server-side progress. One page per call. */
export function listMyDeals(query: { page?: number; limit?: number } = {}, signal?: AbortSignal) {
  return apiList<CustomerDeal>('/me/deals', { limit: 20, ...query }, signal);
}

/** GET /me/deals/:dealId — the buyer's deal with Builtglory's offers and the latest token payment. */
export function getMyDeal(dealId: string, signal?: AbortSignal) {
  return apiGet<BuyerDealDetail>(`/me/deals/${encodeURIComponent(dealId)}`, undefined, signal);
}

/** POST /me/deals/:dealId/offer-decision — answer one pending Builtglory offer. The deal stage stays with Builtglory. */
export function decideDealOffer(dealId: string, body: { offerId: string; decision: 'accepted' | 'rejected'; notes?: string }) {
  return apiSend<BuyerDealDetail>('POST', `/me/deals/${encodeURIComponent(dealId)}/offer-decision`, body);
}

/** PATCH /me/buy-enquiries/:enquiryId/nri — switch the NRI plan; omitted fields keep their stored values. */
export function updateEnquiryNri(enquiryId: string, body: { plan?: NriPlan; country?: string; services?: string[] }) {
  return apiSend<BuyEnquiry>('PATCH', `/me/buy-enquiries/${encodeURIComponent(enquiryId)}/nri`, body);
}

/** PATCH /me/buy-enquiries/:enquiryId/cancel */
export function cancelEnquiry(enquiryId: string, reason?: string) {
  return apiSend<BuyEnquiry>('PATCH', `/me/buy-enquiries/${encodeURIComponent(enquiryId)}/cancel`, reason ? { reason } : {});
}
