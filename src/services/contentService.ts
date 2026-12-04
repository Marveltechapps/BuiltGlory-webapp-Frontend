import { apiGet } from './api';
import type { AppConfig, ContentItem } from '../types/misc';

/** CMS sections the web app reads; `banner` items feed the Home "Offers for you" carousel. */
export type ContentSection = 'faq' | 'legal' | 'about' | 'banner';

/** GET /content?section=… (published CMS items). */
export function listContent(section: ContentSection, signal?: AbortSignal) {
  return apiGet<ContentItem[]>('/content', { section, limit: 100 }, signal);
}

/** GET /app/config */
export function getAppConfig(signal?: AbortSignal) {
  return apiGet<AppConfig>('/app/config', undefined, signal);
}
