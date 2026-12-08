import { apiGet } from './api';
import type { AppConfig, ContentItem } from '../types/misc';
import type { BytesPanelContent, OrganicPagePublic } from '../lib/organicContent';

/** CMS sections the web app reads; `banner` items feed the Home "Offers for you" carousel. */
export type ContentSection = 'faq' | 'legal' | 'about' | 'banner';

/** GET /content?section=… (published CMS items). */
export function listContent(section: ContentSection, signal?: AbortSignal) {
  return apiGet<ContentItem[]>('/content', { section, limit: 100 }, signal);
}

/** GET /organic/page — published Organic page copy (public). */
export function getOrganicPage(signal?: AbortSignal) {
  return apiGet<OrganicPagePublic>('/organic/page', undefined, signal);
}

/** GET /organic/bytes — Built Glory Bytes panels (public). */
export function getOrganicBytes(signal?: AbortSignal) {
  return apiGet<BytesPanelContent[]>('/organic/bytes', undefined, signal);
}

/** GET /app/config */
export function getAppConfig(signal?: AbortSignal) {
  return apiGet<AppConfig>('/app/config', undefined, signal);
}
