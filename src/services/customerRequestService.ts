import { apiList, apiSend } from './api';

/** Record a Builtglory request is raised on: the buyer's sales deal or the seller's sell request. */
export type CustomerRequestEntityType = 'sales_deal' | 'sell_request';
export type CustomerRequestItemKind = 'text' | 'number' | 'date' | 'document' | 'media';
export type CustomerRequestStatus = 'pending' | 'submitted' | 'verified' | 'rejected' | 'cancelled';

export interface CustomerRequestItem {
  key: string;
  label: string;
  kind: CustomerRequestItemKind;
  required: boolean;
  helpText: string;
  documentPurpose: string | null;
  status: Exclude<CustomerRequestStatus, 'cancelled'>;
  value: string | null;
  documentIds: string[];
  submittedAt: string | null;
  reviewNote: string | null;
}

export interface CustomerRequest {
  _id: string;
  referenceId: string;
  entityType: CustomerRequestEntityType;
  entityId: string;
  title: string;
  message: string;
  status: CustomerRequestStatus;
  dueAt: string | null;
  items: CustomerRequestItem[];
  createdAt: string | null;
}

export interface CustomerRequestAnswer { key: string; value?: string | number; documentIds?: string[] }

/** GET /me/customer-requests for one deal or sell request. */
export async function listCustomerRequests(entityType: CustomerRequestEntityType, entityId: string, signal?: AbortSignal) {
  const { items } = await apiList<CustomerRequest>('/me/customer-requests', { entityType, entityId, limit: 50 }, signal);
  return items ?? [];
}

/** POST /me/customer-requests/:id/submit — answers for pending or rejected items. */
export function submitCustomerRequest(requestId: string, items: CustomerRequestAnswer[]) {
  return apiSend<CustomerRequest>('POST', `/me/customer-requests/${encodeURIComponent(requestId)}/submit`, { items });
}
