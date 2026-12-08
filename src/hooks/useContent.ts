'use client';

import { useMemo } from 'react';
import { useApiQuery } from './useApiQuery';
import { getOrganicBytes, getOrganicPage, listContent, type ContentSection } from '../services/contentService';
import { BYTES } from '../lib/catalog';
import { mergeBytes } from '../lib/organicContent';

export function useContent(section: ContentSection) {
  return useApiQuery((signal) => listContent(section, signal), [section]);
}

/** Published Organic page content, or null while loading / when the request fails (the design copy shows). */
export function useOrganicPage() {
  return useApiQuery((signal) => getOrganicPage(signal), []).data?.content ?? null;
}

/** Built Glory Bytes stories with dashboard edits applied once they load; the design copy until then. */
export function useBytesStories() {
  const { data } = useApiQuery((signal) => getOrganicBytes(signal), []);
  return useMemo(() => (data ? mergeBytes(data) : BYTES), [data]);
}
