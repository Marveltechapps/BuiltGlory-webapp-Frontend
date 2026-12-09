// Organic page and Built Glory Bytes copy managed in the dashboard (GET /organic/page, GET /organic/bytes).
// Dashboard fields start empty, so every field falls back to the design copy until an editor fills it in.
import { BYTES, type BytesStory } from './catalog';
import { ICONS } from './icons';

export type OrganicButtonAction = 'scroll_listings' | 'open_call_us' | 'open_build_request' | 'open_buy_results';
interface OrganicButton { label: string; action: OrganicButtonAction }
interface OrganicCard { id: string; icon: string; title: string; line: string; visible: boolean }
interface OrganicFeature { id: string; icon: string; title: string; description: string; visible: boolean }

export type OrganicMonitorMetric = 'aqi' | 'pm25' | 'co2' | 'humidity' | 'temperature' | 'tds' | 'ph' | 'hardness';

/** Published page content (organic.schemas.js `pageContent`). */
export interface OrganicPageContent {
  hero: { image: string; badge: string; headline: string; intro: string; primary: OrganicButton; secondary: OrganicButton };
  why: { title: string; text: string; cards: OrganicCard[] };
  wellness: { title: string; text: string; features: OrganicFeature[] };
  monitor?: { showSample: boolean; label: string; title: string; values: Partial<Record<OrganicMonitorMetric, number>> };
  closing: { title: string; text: string; buttons: [OrganicButton, OrganicButton] };
}
export interface OrganicPagePublic { content: Partial<OrganicPageContent> | null; version: number; publishedAt: string | null }

export interface BytesPanelContent {
  key: 'plots_land' | 'commercial' | '3d_home' | 'residential' | 'organic_home';
  name: string; badge: string; whyHeading: string; title: string; intro: string;
  stats: Array<{ id: string; value: string; label: string }>;
  points: Array<{ id: string; icon: string; title: string; description: string }>;
  disclaimer: string;
}

/** [icon, title, description] rows, as the design data uses them. */
export type CopyRow = [string, string, string];

const pick = (value: string | undefined | null, fallback: string) => (value?.trim() ? value.trim() : fallback);
const icon = (name: string | undefined, fallback: string) => (name && ICONS[name] ? name : fallback);

/** Dashboard rows replace the design rows only when at least one visible row has a title. */
function rows<T extends { icon: string; title: string; visible?: boolean }>(items: T[] | undefined, describe: (item: T) => string, fallback: CopyRow[]): CopyRow[] {
  const shown = (items ?? []).filter((it) => it.visible !== false && it.title.trim());
  if (!shown.length) return fallback;
  return shown.map((it, i) => [icon(it.icon, fallback[i % fallback.length]?.[0] ?? 'leaf'), it.title.trim(), describe(it).trim()]);
}

export interface OrganicCopy {
  badge: string; headline: string | null; intro: string | null; primaryLabel: string; secondaryLabel: string;
  whyTitle: string; whyText: string; why: CopyRow[];
  wellnessTitle: string; wellnessText: string; wellness: CopyRow[];
  closingTitle: string; closingText: string; closingPrimary: string; closingSecondary: string;
}

/** Design copy for the Organic page; `headline`/`intro` null means "use the design pitch". */
export function organicCopy(design: Omit<OrganicCopy, 'headline' | 'intro'>, page?: Partial<OrganicPageContent> | null): OrganicCopy {
  const c = page ?? {};
  return {
    badge: pick(c.hero?.badge, design.badge),
    headline: c.hero?.headline?.trim() || null,
    intro: c.hero?.intro?.trim() || null,
    primaryLabel: pick(c.hero?.primary?.label, design.primaryLabel),
    secondaryLabel: pick(c.hero?.secondary?.label, design.secondaryLabel),
    whyTitle: pick(c.why?.title, design.whyTitle),
    whyText: pick(c.why?.text, design.whyText),
    why: rows(c.why?.cards, (it) => it.line, design.why),
    wellnessTitle: pick(c.wellness?.title, design.wellnessTitle),
    wellnessText: pick(c.wellness?.text, design.wellnessText),
    wellness: rows(c.wellness?.features, (it) => it.description, design.wellness),
    closingTitle: pick(c.closing?.title, design.closingTitle),
    closingText: pick(c.closing?.text, design.closingText),
    closingPrimary: pick(c.closing?.buttons?.[0]?.label, design.closingPrimary),
    closingSecondary: pick(c.closing?.buttons?.[1]?.label, design.closingSecondary),
  };
}

const BYTES_KEY: Record<BytesPanelContent['key'], string> = { plots_land: 'plot', commercial: 'commercial', '3d_home': '3d', residential: 'residential', organic_home: 'organic' };

/** Design stories with any dashboard edits laid over them; colours always stay from the design. */
export function mergeBytes(panels: BytesPanelContent[] | null | undefined): Record<string, BytesStory> {
  const out: Record<string, BytesStory> = { ...BYTES };
  for (const panel of panels ?? []) {
    const key = BYTES_KEY[panel.key];
    const base = key ? BYTES[key] : undefined;
    if (!key || !base) continue;
    const stats = panel.stats.filter((s) => s.value.trim() && s.label.trim()).map((s): [string, string] => [s.value.trim(), s.label.trim()]);
    out[key] = {
      ...base,
      name: pick(panel.name, base.name),
      why: pick(panel.whyHeading, base.why),
      title: pick(panel.title, base.title),
      line: pick(panel.intro, base.line),
      ...(stats.length ? { stats } : {}),
      points: rows(panel.points, (p) => p.description, base.points),
      ...(panel.disclaimer.trim() ? { note: panel.disclaimer.trim() } : {}),
    };
  }
  return out;
}
