'use client';

import { useApiQuery } from './useApiQuery';
import { listContent, type ContentSection } from '../services/contentService';

export function useContent(section: ContentSection) {
  return useApiQuery((signal) => listContent(section, signal), [section]);
}
