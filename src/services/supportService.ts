import { ApiError, apiGet, apiList, apiSend } from './api';
import type { CallbackSlot, SupportCategory, SupportTicket } from '../types/misc';

/** POST /support/tickets */
export function createTicket(payload: { category: SupportCategory; subject: string; message: string; attachments?: string[] }) {
  return apiSend<SupportTicket>('POST', '/support/tickets', { ...payload, channel: 'ticket' });
}

/** GET /me/support/tickets */
export function listMyTickets(signal?: AbortSignal) {
  return apiList<SupportTicket>('/me/support/tickets', { channel: 'ticket', sort: 'newest', limit: 5 }, signal);
}

/** GET /me/support/tickets/:ticketId */
export function getTicket(ticketId: string, signal?: AbortSignal) {
  return apiGet<SupportTicket>(`/me/support/tickets/${encodeURIComponent(ticketId)}`, undefined, signal);
}

/** POST /me/support/tickets/:ticketId/responses */
export function replyToTicket(ticketId: string, message: string) {
  const clientMessageId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return apiSend<SupportTicket>('POST', `/me/support/tickets/${encodeURIComponent(ticketId)}/responses`, { message, clientMessageId });
}

/** POST /me/support/tickets/:ticketId/responses `{ resolve: true }` — marks the ticket resolved without a reply. */
export function resolveTicket(ticketId: string) {
  return apiSend<SupportTicket>('POST', `/me/support/tickets/${encodeURIComponent(ticketId)}/responses`, { resolve: true });
}

/** POST /me/support/tickets/:ticketId/read */
export function markTicketRead(ticketId: string) {
  return apiSend<SupportTicket>('POST', `/me/support/tickets/${encodeURIComponent(ticketId)}/read`);
}

/** POST /me/support/tickets/:ticketId/close */
export function closeTicket(ticketId: string) {
  return apiSend<SupportTicket>('POST', `/me/support/tickets/${encodeURIComponent(ticketId)}/close`);
}

/** POST /me/support/tickets/:ticketId/reopen */
export function reopenTicket(ticketId: string) {
  return apiSend<SupportTicket>('POST', `/me/support/tickets/${encodeURIComponent(ticketId)}/reopen`);
}

/** GET /me/support/live-chat — the customer's active live chat, or null. */
export function getLiveChat(signal?: AbortSignal) {
  return apiGet<SupportTicket | null>('/me/support/live-chat', undefined, signal);
}

/** POST /me/support/live-chat */
export function startLiveChat(message: string) {
  return apiSend<SupportTicket>('POST', '/me/support/live-chat', { category: 'general', subject: 'Live chat', message });
}

/** POST /callbacks */
export function requestCallback(slot: CallbackSlot, sourceScreen: string) {
  return apiSend<unknown>('POST', '/callbacks', { source: 'help_support', sourceScreen, category: 'general', bestTimePreference: slot });
}

/** POST /callbacks — advisor callback tied to a property (Enquiry Status actions). */
export async function requestPropertyCallback(body: { propertyId: string; enquiryId?: string; reason: string; category?: 'property_inquiry' | 'pricing' | 'general'; bestTimePreference?: CallbackSlot; preferredTime?: string }) {
  const payload = { source: 'property_detail', sourceScreen: 'enquiry_status', category: body.category ?? 'property_inquiry', ...body };
  try {
    return await apiSend<unknown>('POST', '/callbacks', payload);
  } catch (err) {
    // A server without enquiry-linked callbacks rejects the unknown key; the request itself is still valid without it.
    if (body.enquiryId && isUnknownKeyError(err, 'enquiryId')) {
      const { enquiryId: _enquiryId, ...withoutEnquiry } = payload;
      return apiSend<unknown>('POST', '/callbacks', withoutEnquiry);
    }
    throw err;
  }
}

function isUnknownKeyError(err: unknown, key: string): boolean {
  if (!(err instanceof ApiError) || err.status !== 400) return false;
  const texts = [err.message, ...err.details.map((d) => `${d.message ?? ''} ${JSON.stringify(d)}`)];
  return texts.some((t) => /unrecognized key/i.test(t) && t.includes(key));
}

/** POST /callbacks — Senior Citizen assisted buying / selling "Request a call back" (same payload as the mobile app). */
export function requestSeniorCallback(mode: 'buy' | 'sell') {
  return apiSend<unknown>('POST', '/callbacks', {
    source: 'help_support',
    sourceScreen: mode === 'buy' ? 'web_buy_senior' : 'web_sell_senior',
    category: 'property_inquiry',
    reason: mode === 'buy' ? 'Senior Citizen assisted buying — call back request' : 'Senior Citizen assisted selling — call back request',
  });
}

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

/** POST /callbacks — NRI Maintenance request; the relationship manager calls back with a quote (same payload as the mobile app). */
export function requestNriMaintenance(body: { propertyId?: string; propertyTitle?: string; services: string[]; name: string; country: string; mobile: string; email?: string }) {
  const reason = [
    'NRI Maintenance request',
    `Services: ${body.services.join(', ')}`,
    `Name: ${body.name}`,
    `Country: ${body.country}`,
    `Mobile/WhatsApp: ${body.mobile}`,
    body.email && `Email: ${body.email}`,
    body.propertyTitle && `Property: ${body.propertyTitle}`,
  ].filter(Boolean).join(' · ').slice(0, 1000);
  const propertyId = body.propertyId && OBJECT_ID.test(body.propertyId) ? body.propertyId : undefined;
  return apiSend<unknown>('POST', '/callbacks', {
    source: propertyId ? 'property_detail' : 'help_support',
    sourceScreen: 'web_nri_maintenance',
    category: 'general',
    ...(propertyId ? { propertyId } : {}),
    reason,
  });
}
