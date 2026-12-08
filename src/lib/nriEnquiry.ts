// NRI purchase choices on an enquiry. New enquiries store them in `nri`; enquiries sent before that field existed
// carried them as `enquiryTypes` tags, which are still read back here.
import type { BuyEnquiry, NriPlan } from '../types/enquiry';

export type { NriPlan };
export interface NriPurchase { plan: NriPlan; country: string; services: string[] }

export const nriPlanLabel = (plan: NriPlan | null) => (plan === 'maintain' ? 'Buy + Builtglory Maintenance' : 'Buy only');

const TAG_MAX = 80; // buyEnquiries.schema.js: each tag ≤ 80 characters, at most 10 tags per enquiry
const PLAN = 'NRI plan: ';
const COUNTRY = 'NRI country: ';
const SERVICES = 'NRI services: ';
const SEP = '; ';

/** Tags for one NRI purchase. Services share tags (up to 80 characters each) so all of them fit the 10-tag limit. */
export function nriTags({ plan, country, services }: NriPurchase): string[] {
  const tags = [`${PLAN}${nriPlanLabel(plan)}`, `${COUNTRY}${country}`];
  if (plan !== 'maintain') return tags;
  let line = '';
  for (const s of services) {
    const next = line ? `${line}${SEP}${s}` : `${SERVICES}${s}`;
    if (line && next.length > TAG_MAX) { tags.push(line); line = `${SERVICES}${s}`; } else line = next;
  }
  return line ? [...tags, line] : tags;
}

/** The NRI purchase behind an enquiry, or null for a regular one. Also reads the earlier one-service-per-tag form. */
export function nriPurchaseOf(tags?: string[]): NriPurchase | null {
  const after = (prefix: string) => (tags ?? []).filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length));
  const plan = after(PLAN)[0];
  if (!plan) return null;
  return {
    plan: plan === nriPlanLabel('maintain') ? 'maintain' : 'self',
    country: after(COUNTRY)[0] ?? '',
    services: [...after(SERVICES).flatMap((t) => t.split(SEP)), ...after('NRI service: ')],
  };
}

/** `nri` body for `POST /buy-enquiries`; services only apply to the maintenance plan. */
export const nriPayload = ({ plan, country, services }: NriPurchase) => ({
  plan,
  ...(country ? { country } : {}),
  services: plan === 'maintain' ? services : [],
});

/** The enquiry's NRI plan: the stored `nri` field, else the legacy tags. */
export function nriOf(enquiry: Pick<BuyEnquiry, 'nri' | 'enquiryTypes'>): NriPurchase | null {
  const { nri } = enquiry;
  if (nri?.plan) return { plan: nri.plan, country: nri.country ?? '', services: nri.plan === 'maintain' ? nri.services ?? [] : [] };
  return nriPurchaseOf(enquiry.enquiryTypes);
}
