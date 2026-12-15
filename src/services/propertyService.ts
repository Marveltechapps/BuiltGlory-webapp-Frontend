import { apiGet, apiList, apiSend } from './api';
import type { Property, PropertyListQuery } from '../types/property';

/** GET /properties (public). Upcoming launches are not shown in the app. */
export async function listProperties(query: PropertyListQuery, signal?: AbortSignal) {
  const res = await apiList<Property>('/properties', { ...query, upcoming: false }, signal);
  return { ...res, items: (res.items ?? []).filter((p) => !p.isUpcoming) };
}

/** GET /properties/:propertyId (public). */
export function getProperty(propertyId: string, signal?: AbortSignal) {
  return apiGet<Property>(`/properties/${encodeURIComponent(propertyId)}`, undefined, signal);
}

/** POST /properties/:propertyId/save */
export function saveProperty(propertyId: string) {
  return apiSend<Property>('POST', `/properties/${encodeURIComponent(propertyId)}/save`);
}

/** DELETE /properties/:propertyId/save (204). */
export function unsaveProperty(propertyId: string) {
  return apiSend<void>('DELETE', `/properties/${encodeURIComponent(propertyId)}/save`);
}

/** GET /me/favorites */
export async function getFavorites(signal?: AbortSignal) {
  const list = await apiGet<Property[]>('/me/favorites', undefined, signal);
  return (list ?? []).filter((p) => !p.isUpcoming);
}
