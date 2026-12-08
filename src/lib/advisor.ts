import type { AssignedAdvisor } from '../types/property';
import { digits, initials } from './format';

/** Advisor shown on property, enquiry and visit screens; null until the Builtglory team assigns one. */
export const advisorName = (a?: AssignedAdvisor | null) => a?.name?.trim() || null;

export const advisorInitials = (a?: AssignedAdvisor | null) => initials(advisorName(a) ?? 'Builtglory') || 'BG';

/** `tel:` link to the advisor, or null so callers fall back to the support line. */
export const advisorTel = (a?: AssignedAdvisor | null) => {
  const d = digits(a?.phone ?? '');
  if (d.length < 10) return null;
  return `tel:+${d.length === 10 ? `91${d}` : d}`;
};

/** "4.8★ (12)" or null when the advisor has no rating yet. */
export const advisorRating = (a?: AssignedAdvisor | null) => {
  if (a?.rating == null || !Number.isFinite(a.rating) || a.rating <= 0) return null;
  const count = a.ratingCount ? ` (${a.ratingCount})` : '';
  return `${a.rating.toFixed(1)}★${count}`;
};
