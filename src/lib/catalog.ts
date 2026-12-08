// Option lists defined by the design (labels, icons) and how each maps to the backend enums.
import type { ApiPropertyType } from '../types/property';
import type { SupportCategory } from '../types/misc';

export interface PropertyTypeOption {
  id: string;
  /** Backend `type` enum; `null` for a mode that is not a listing type (Senior Citizen). */
  api: ApiPropertyType | null;
  label: string;
  sub: string;
  icon: string;
}

// 14 property types per spec (B-01 / SL-01). `senior` is a mode, not an API type: Buy shows senior-friendly
// homes (derived from listing data), Sell lists under the type the seller picks (SENIOR_PROP_TYPES).
export const PROPERTY_TYPES: PropertyTypeOption[] = [
  { id: 'plot', api: 'plot', label: 'Plot', sub: '', icon: 'map-pin' },
  { id: 'apartment', api: 'apartment', label: 'Apartment', sub: '', icon: 'building-2' },
  { id: 'villa', api: 'villa', label: 'Villa', sub: '', icon: 'home' },
  { id: 'commercial', api: 'commercial', label: 'Commercial', sub: '', icon: 'briefcase' },
  { id: 'land', api: 'land', label: 'Land', sub: 'Land Bank', icon: 'map' },
  { id: 'fractional', api: 'fractional', label: 'Fractional', sub: 'Ownership', icon: 'pie-chart' },
  { id: '3d-print', api: '3d_printing', label: '3D Print', sub: 'Home', icon: 'box' },
  { id: 'organic', api: 'organic_home', label: 'Organic', sub: 'Home', icon: 'leaf' },
  { id: 'ceo-mansion', api: 'ceo_mansion', label: 'Luxury', sub: 'Mansion', icon: 'crown' },
  { id: 'holiday', api: 'holiday_home', label: 'Holiday', sub: 'Home', icon: 'umbrella' },
  { id: 'farmhouse', api: 'farmhouse', label: 'Farmhouse', sub: '', icon: 'warehouse' },
  { id: 'nri', api: 'nri', label: 'NRI', sub: 'Services', icon: 'globe' },
  { id: 'senior', api: null, label: 'Senior', sub: 'Citizen', icon: 'heart-handshake' },
  { id: 'interior', api: 'interior', label: 'Interior', sub: '', icon: 'sofa' },
];

/**
 * Buy-side category routing (Home, Search, Buy picker): NRI Services browses every home in NRI mode,
 * Organic opens the Organic page on its Homes tab, others open the listing.
 */
export const buyTypeHref = (id: string) => (id === 'nri' ? '/browse?nri=1' : id === 'organic' ? '/organic?sub=homes' : `/browse?type=${encodeURIComponent(id)}`);

/**
 * Organic page tabs: [key, label, photo, what it shows] — the same listings as Buy, grouped.
 * `null` shows every type; `'senior'` shows senior-friendly homes (derived from listing data, not a backend type).
 */
export const ORGANIC_SUBS: Array<[key: string, label: string, img: string, shows: ApiPropertyType[] | 'senior' | null]> = [
  ['all', 'All', 'p11', null],
  ['residential', 'Residential', 'p6', ['apartment', 'villa', 'ceo_mansion', 'interior', 'organic_home', '3d_printing', 'holiday_home', 'fractional', 'residential']],
  ['commercial', 'Commercial', 'p4', ['commercial']],
  ['plot', 'Plot', 'p3', ['plot', 'land']],
  ['farmhouse', 'Farmhouse', 'p14', ['farmhouse']],
  ['apartment', 'Apartment', 'p1', ['apartment', 'interior']],
  ['villa', 'Villa', 'p2', ['villa', 'fractional']],
  ['homes', 'Homes', 'p11', ['organic_home', '3d_printing', 'ceo_mansion', 'holiday_home']],
  ['3d', '3D Homes', 'p10', ['3d_printing']],
  ['senior', 'Senior Citizen', 'senior', 'senior'],
];
export const organicSub = (key?: string | null) => ORGANIC_SUBS.find(([k]) => k === key) ?? ORGANIC_SUBS[0]!;

/** Senior Citizen selling: the property type picked on Basic Details decides the listed backend type. */
export const SENIOR_PROP_TYPES: Array<[string, ApiPropertyType]> = [['Apartment', 'apartment'], ['Villa', 'villa'], ['Independent House', 'villa'], ['Plot', 'plot'], ['Commercial', 'commercial']];
export const seniorPropType = (label?: string) => SENIOR_PROP_TYPES.find(([l]) => l === label)?.[1];

/** Senior Citizen assisted Buy / Sell benefits. */
export const SENIOR_BUY: Array<[string, string]> = [['user-round', 'Dedicated advisor'], ['car', 'Site visit pickup & drop'], ['file-text', 'Doorstep document help'], ['accessibility', 'Lift or ground-floor homes'], ['hospital', 'Hospital nearby']];
export const SENIOR_SELL: Array<[string, string]> = [['user-round', 'Dedicated advisor'], ['file-text', 'Doorstep document pickup'], ['zap', 'Priority verification'], ['camera', 'Home visit for photos']];

/** NRI Maintenance services (Buy › NRI Services) — charges are quoted per property. */
export const NRI_SERVICES: Array<[string, string]> = [
  ['sparkles', 'Cleaning & upkeep'], ['camera', 'Inspections with photo reports'], ['receipt', 'Electricity, water & tax payments'],
  ['wrench', 'Plumbing & electrical repairs'], ['building', 'Society maintenance dues'], ['users', 'Tenant search & rent collection'],
  ['key-round', 'Safe key custody'], ['file-text', 'Document custody'],
];
/** Every service except tenant search starts ticked (design default). */
export const DEFAULT_NRI_SERVICES = NRI_SERVICES.map(([, t]) => t).filter((t) => t !== 'Tenant search & rent collection');
export const NRI_COUNTRIES: Array<[string, string]> = [['UAE', '+971'], ['USA', '+1'], ['UK', '+44'], ['Singapore', '+65'], ['Canada', '+1'], ['Australia', '+61'], ['Saudi Arabia', '+966'], ['Other', '+']];

/** Category photo for each tile (design art in public/img — decorative, never shown as a listing photo). */
export const CAT_IMG: Record<string, string> = { plot: 'p3', apartment: 'p1', villa: 'p2', commercial: 'p4', land: 'p8', fractional: 'p9', '3d-print': 'p10', organic: 'p11', 'ceo-mansion': 'p12', holiday: 'p13', farmhouse: 'p14', nri: 'nri', senior: 'senior', interior: 'p15' };
/** Design photo by key; category and interior photos also ship as a smaller `-s` file for tiles and cards. */
export const designImg = (key: string, small = false) => `/img/${key}${small ? '-s' : ''}.jpg`;
export const catImg = (id: string) => designImg(CAT_IMG[id] ?? 'p1', true);

/** Popular localities (Home chips, footer, search). */
export const TRENDING = ['Adyar', 'Velachery', 'OMR', 'ECR', 'Anna Nagar', 'Nungambakkam', 'Porur', 'T. Nagar'];

/** Built Glory Bytes — category story shown on Buy results and on each property page (design copy). */
export interface BytesStory {
  name: string; why: string; tint: string; border: string; ink: string; title: string; line: string;
  stats?: Array<[string, string]>; points: Array<[string, string, string]>; note?: string;
}
export const RETURNS_NOTE = 'Returns are not guaranteed. Past appreciation does not indicate future performance.';
export const BYTES: Record<string, BytesStory> = {
  plot: {
    name: 'Plots & Land', why: 'Why invest in this land', tint: '#FFFBEB', border: '#FDE68A', ink: '#92400E',
    title: "We support 'Financial Peace' through land investment",
    line: 'Our plots sit in prime locations, each with a clear legal title and statutory approvals from the government. Land has historically been one of the highest-appreciating assets.',
    points: [['map-pin', 'Prime locations', 'Plots in high-growth pockets of Chennai'], ['file-check', 'Clear legal title', 'Title verified by Builtglory before listing'], ['landmark', 'Government approvals', 'Statutory approvals in place'], ['trending-up', 'High-appreciating asset', 'Prime land has historically appreciated well']],
    note: RETURNS_NOTE,
  },
  commercial: {
    name: 'Commercial', why: 'Why this commercial property', tint: '#EFF6FF', border: '#BFDBFE', ink: '#1E40AF',
    title: 'Find financial peace with Comminfra',
    line: 'Commercial property built for asset appreciation and rental income, with strong return potential over a 10-year horizon. Investment · Financial peace · Solution.',
    points: [['map-pin', 'Location advantage', 'Business districts and IT corridors'], ['calendar-clock', 'Long-term rental income', 'Steady rent from long leases'], ['globe', 'International tenant demand', 'Space suited to international clients'], ['file-text', 'Transparent investment terms', 'Clear terms, no hidden costs'], ['wrench', 'Property management', 'Builtglory manages the property for you'], ['key-round', 'Freehold ownership', 'You own the property outright'], ['trending-up', 'Property appreciation', 'Built for long-term value growth']],
    note: RETURNS_NOTE,
  },
  '3d': {
    name: '3D Home', why: 'Why a 3D printed home', tint: '#F0FDFA', border: '#99F6E4', ink: '#115E59',
    title: 'We build in just months',
    line: "3D printing isn't just a method. It's a movement toward smarter, faster and greener construction. Homes are designed for resilience, lower carbon impact and comfort, with stunning interior and exterior design, modern architectural curves, elegance and cost savings.",
    stats: [['5×', 'Faster build'], ['40%', 'Less labour & waste'], ['100 yr', 'Lifespan'], ['±2 mm', 'Print accuracy']],
    points: [['timer', 'Speed', 'Automated wall printing runs continuously, cutting weeks or months from build time'], ['piggy-bank', 'Cost savings', '30–40% less labour and material waste'], ['shield-check', 'Strength', 'Monolithic structure with fewer joints'], ['pen-tool', 'Design freedom', 'Complex curves and custom shapes, built easily'], ['leaf', 'Eco-friendly', 'Lower carbon footprint, less cement and water'], ['hourglass', 'Durability', '80–100 year lifespan'], ['award', 'Quality', 'Consistent, precision-controlled results'], ['crosshair', 'Precision', 'Computer-controlled printing within ±2 mm, no formwork errors']],
  },
  residential: {
    name: 'Residential', why: 'Why this home', tint: '#F5F3FF', border: '#DDD6FE', ink: '#5B21B6',
    title: 'Trusted foundations for timeless homes',
    line: 'Residents live in bright, quiet, energy-efficient homes, and projects are handed over faster.',
    stats: [['30–40%', 'Faster handover'], ['45%', 'Lower energy use'], ['95%+', 'Client satisfaction']],
    points: [['layers', 'Isolated footing', 'Proven foundation for every column'], ['columns-3', 'Pile foundation', 'Deep support where the soil needs it'], ['brick-wall', 'Brick & mortar masonry', 'Time-tested, solid walls']],
  },
  organic: {
    name: 'Organic Home', why: 'Why an organic home', tint: '#F0FDF4', border: '#BBF7D0', ink: '#166534',
    title: 'We specialise in organic home construction',
    line: "Together, we save the next generation. If you care about your family's health and future, Builtglory is your next move. We deliver a home that protects your children's health and future.",
    points: [['sprout', 'Organic construction', 'Homes built the natural way'], ['gauge', 'Air & water monitoring', 'Indoor sensors track air and water quality'], ['wind', 'Better air quality', 'Cross-ventilation, earth walls and indoor plants'], ['sun', 'Energizing light', 'Rooms planned around natural daylight'], ['baby', "Children's health", 'A healthier home for your family'], ['heart-handshake', 'Next generation', 'Building for the future, together']],
  },
};
const BYTES_FOR: Record<string, string> = { plot: 'plot', land: 'plot', commercial: 'commercial', '3d-print': '3d', apartment: 'residential', villa: 'residential', 'ceo-mansion': 'residential', interior: 'residential', organic: 'organic' };
/** Story for a design category id (e.g. '3d-print'); pass `useBytesStories()` to include dashboard edits. */
export const bytesFor = (typeId?: string | null, stories: Record<string, BytesStory> = BYTES): BytesStory | null => (typeId ? stories[BYTES_FOR[typeId] ?? ''] ?? null : null);

export const typeByApi = (api?: string) => PROPERTY_TYPES.find((t) => t.api === api);
export const typeById = (id?: string | null) => PROPERTY_TYPES.find((t) => t.id === id);
export const typeLabel = (api?: string) => {
  if (api === 'residential') return 'Residential';
  return typeByApi(api)?.label ?? (api ? api.replace(/_/g, ' ') : 'Property');
};

export interface SpecOption { label: string; icon: string }

export const SPECS: SpecOption[] = [
  { label: 'Lift', icon: 'arrow-up-down' },
  { label: 'Gym', icon: 'dumbbell' },
  { label: 'Pool', icon: 'waves' },
  { label: 'Garden', icon: 'trees' },
  { label: 'Parking', icon: 'car' },
  { label: 'Security', icon: 'circle-check-big' },
  { label: 'Power Backup', icon: 'zap' },
  { label: 'CCTV', icon: 'video' },
  { label: 'Club House', icon: 'users' },
  { label: 'Wifi', icon: 'wifi' },
  { label: 'Solar', icon: 'sun' },
  { label: 'EV Charger', icon: 'plug' },
  { label: 'Servants', icon: 'user' },
  { label: 'Lounge', icon: 'sofa' },
  { label: 'Library', icon: 'book-open' },
  { label: 'Play Area', icon: 'baby' },
  { label: 'Jogging Track', icon: 'footprints' },
  { label: 'Pet Friendly', icon: 'dog' },
  { label: 'Fire Safety', icon: 'flame' },
  { label: 'Rainwater', icon: 'cloud-rain' },
];

export const SELL_AMENITIES: SpecOption[] = [...SPECS,
  { label: 'Modular Kitchen', icon: 'cooking-pot' }, { label: 'Marble flooring', icon: 'grid-3x3' },
  { label: 'Wooden flooring', icon: 'layers' }, { label: 'AC', icon: 'air-vent' },
  { label: 'RO water', icon: 'droplets' }, { label: 'Geyser', icon: 'thermometer' },
  { label: 'Wardrobes', icon: 'archive' }, { label: 'Intercom', icon: 'phone-call' },
];

const AMEN_ICON: Record<string, string> = Object.fromEntries(SELL_AMENITIES.map((s) => [s.label.toLowerCase(), s.icon]));
export const amenityIcon = (label: string) => AMEN_ICON[label.toLowerCase()] ?? 'circle-check-big';

export const SUBTYPES: Record<string, string[]> = {
  apartment: ['Studio', 'Builder Floor', 'Penthouse', 'Standalone', 'Gated Community'],
  villa: ['Independent Villa', 'Row House', 'Twin Villa'],
  commercial: ['Office Space', 'Shop / Showroom', 'Warehouse', 'Co-working'],
  plot: ['Residential Plot', 'Commercial Plot', 'Agricultural'],
  land: ['Agricultural', 'Residential Zone', 'Industrial'],
  fractional: ['Apartment Share', 'Villa Share', 'Commercial Share'],
  interior: ['Full Home', 'Kitchen', 'Living', 'Bedroom', 'Office'],
  nri: ['Apartment', 'Villa', 'Plot'],
  senior: SENIOR_PROP_TYPES.map(([label]) => label),
  farmhouse: ['Farmhouse', 'Weekend Home'],
  holiday: ['Beach Home', 'Hill Home', 'City Home'],
  'ceo-mansion': ['Mansion', 'Estate'],
  organic: ['Organic Home', 'Eco Villa'],
  '3d-print': ['Printed Home', 'Modular Print'],
};
export const BHKS = ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK', 'Studio'];
export const AGES = ['Under Construction', '0–1 year', '1–5 years', '5–10 years', '10+ years'];
export const FACINGS = ['North', 'South', 'East', 'West'];
export const OWNERSHIPS = ['Freehold', 'Leasehold', 'Co-op', 'Power of Attorney'];
export const FURNISHINGS = ['Unfurnished', 'Semi-Furnished', 'Furnished'];
export const PARKING_TYPES = ['Covered', 'Open', 'Stilt'];

export const AUTH_FEATURES: Array<[string, string, string]> = [
  ['shield-check', 'Only verified homes', 'Every listing passes legal, title and on-site checks before it goes live.'],
  ['badge-indian-rupee', '0% brokerage', 'Buy or sell directly with Builtglory. No middlemen, no hidden fees.'],
  ['video', 'Tour from anywhere', '360° walkthroughs, aerial views and live NRI video calls.'],
];

export const ONBOARDING_SLIDES = [
  { icon: 'shield-check', tone: 'brand', title: 'Only verified homes', body: 'Every listing passes legal, title and on-site checks before you ever see it.' },
  { icon: 'badge-indian-rupee', tone: 'green', title: 'Zero brokerage', body: 'Buy or sell directly. No middlemen, no hidden commissions — ever.' },
  { icon: 'video', tone: 'violet', title: 'Tour from anywhere', body: '3D walkthroughs, aerial views and live NRI video visits, all in-app.' },
] as const;

export const CANCEL_REASONS = ['Changed my mind', 'Found another property', 'Price too high', 'No response from advisor', 'Other'];
export const DELETE_REASONS = ['I found a property already', 'I am not planning to buy or sell now', 'Too many calls or notifications', 'I have privacy concerns', 'I created a duplicate account', 'Other'];

// Raise-ticket categories shown in the design → supportTickets category enum.
export const TICKET_CATEGORIES: Array<{ label: string; api: SupportCategory }> = [
  { label: 'Enquiry', api: 'property_inquiry' },
  { label: 'Site visit', api: 'property_inquiry' },
  { label: 'Listing', api: 'general' },
  { label: 'Payment', api: 'payment' },
  { label: 'Documents', api: 'general' },
  { label: 'App issue', api: 'technical' },
];

export const TICKET_CATEGORY_LABEL: Record<SupportCategory, string> = {
  property_inquiry: 'Property enquiry', payment: 'Payment', technical: 'App issue', kyc: 'KYC', general: 'General', complaint: 'Complaint',
};

// Popular-city list from the onboarding design and their coordinates for nearest-city GPS matching.
export const CITY_COORDS: Record<string, [number, number]> = {
  Chennai: [13.08, 80.27], Bengaluru: [12.97, 77.59], Bangalore: [12.97, 77.59], Hyderabad: [17.38, 78.48], Mumbai: [19.07, 72.87], Pune: [18.52, 73.85], 'Delhi NCR': [28.61, 77.21], Delhi: [28.61, 77.21],
};
export const CITIES = ['Chennai', 'Bengaluru', 'Hyderabad', 'Mumbai', 'Pune', 'Delhi NCR', 'Kolkata', 'Ahmedabad', 'Kochi', 'Coimbatore', 'Jaipur', 'Chandigarh'];
export const cityCenter = (city?: string | null) => {
  if (!city) return null;
  const hit = CITY_COORDS[city] ?? Object.entries(CITY_COORDS).find(([name]) => name.toLowerCase() === city.toLowerCase())?.[1];
  return hit ? { latitude: hit[0], longitude: hit[1] } : null;
};
export const nearestCity = (lat: number, lon: number) => {
  let best = 'Chennai', min = Infinity;
  for (const [c, [la, lo]] of Object.entries(CITY_COORDS)) { const d = (la - lat) ** 2 + (lo - lon) ** 2; if (d < min) { min = d; best = c; } }
  return best;
};
