'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { PropCard } from '../ui/PropCard';
import { HeroVideo } from '../ui/HeroVideo';
import { Loading, ErrorState } from '../ui/StateViews';
import { OrganicPitch } from './OrganicPitch';
import { useProperties } from '../../hooks/useProperties';
import { useOrganicPage } from '../../hooks/useContent';
import { organicCopy, type CopyRow } from '../../lib/organicContent';
import { ORGANIC_SUBS, designImg, organicSub, typeLabel } from '../../lib/catalog';
import { cx } from '../../lib/format';
import { currentPrice, isSeniorFriendly, propertyArea, propertyBhk, propertyCity, propertyLocation } from '../../lib/property';
import type { Property } from '../../types/property';

/** Organic palette from the design. */
const OG = { deep: '#14532D', mid: '#166534', leaf: '#15803D', mint: '#DCFCE7', soft: '#F0FDF4', cream: '#FAF8F1', sand: '#EFE9D8' };
const WRAP = 'mx-auto w-full max-w-[1280px] px-6 lg:px-10';

const ORGANIC_WHY: CopyRow[] = [
  ['brick-wall', 'Earth-block walls', 'Compressed earth blocks keep rooms naturally cool'],
  ['paint-roller', 'Lime plaster', 'A breathable, natural lime finish'],
  ['sprout', 'Kitchen gardens', 'Grow your own greens at home'],
  ['droplets', 'Rainwater harvesting', 'Every drop collected and reused'],
  ['sun', 'Solar-ready roofs', 'Clean power from day one'],
  ['baby', "Children's health", 'A healthier home for your family'],
];
const ORGANIC_WELLNESS: CopyRow[] = [
  ['gauge', 'Air & water monitoring', 'Indoor sensors track air and water quality, with readings in your Builtglory app'],
  ['wind', 'Better air quality', 'Natural cross-ventilation, earth walls and indoor plants for fresher air'],
  ['sun', 'Energizing light', 'Rooms planned around daylight, with warm, low-glare lighting after dark'],
  ['moon', 'Restful sleep', 'Thick, quiet walls and naturally cool bedrooms'],
  ['trees', 'Rejuvenating spaces', 'Courtyards, gardens and greenery woven into every home'],
  ['sparkles', 'Non-toxic cleaning', 'Natural, chemical-free cleaning for your home'],
  ['flower-2', 'Mindful corners', 'A quiet garden nook or meditation deck designed for calm'],
];
/** Design copy; the dashboard's published Organic page replaces any field an editor has filled in. */
const DESIGN = {
  badge: 'Live Organic',
  primaryLabel: 'Explore listings',
  secondaryLabel: 'Contact an organic expert',
  whyTitle: 'Together, we save the next generation',
  whyText: "We deliver a home that protects your children's health and future, built with natural materials and designed to live lightly on the land.",
  why: ORGANIC_WHY,
  wellnessTitle: 'A healthier home you can measure',
  wellnessText: 'Builtglory organic homes come with air and water monitoring, and spaces designed for clean air, daylight, rest and calm.',
  wellness: ORGANIC_WELLNESS,
  closingTitle: 'Build your organic home with Builtglory',
  closingText: 'Tell us about your plot or the home you have in mind. Our organic construction team will plan it with you.',
  closingPrimary: 'Talk to an organic expert',
  closingSecondary: 'Browse all homes',
};
/** Floating hero leaves: [left %, top %, size px, delay s, colour]. */
const LEAVES: Array<[number, number, number, number, string]> = [[66, 12, 24, 0, '#86EFAC'], [90, 18, 30, 0.6, '#BBF7D0'], [74, 68, 22, 1.2, '#4ADE80'], [87, 56, 36, 1.8, '#86EFAC'], [80, 34, 18, 2.4, '#DCFCE7'], [95, 80, 22, 0.9, '#4ADE80']];
const BUDGETS: Array<[number, string]> = [[50, '₹50 L'], [100, '₹1 Cr'], [200, '₹2 Cr'], [500, '₹5 Cr'], [1000, 'Any']];
const BEDS: Array<[string, string]> = [['any', 'Any'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+']];
type Sort = 'relevance' | 'low' | 'high' | 'area';

function LeafShape({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className} style={style}>
      <path d="M6 58C6 28 28 6 58 6c0 30-22 52-52 52Z" fill="currentColor" />
      <path d="M8 56 42 22" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const inSub = (p: Property, key: string) => { const shows = organicSub(key)[3]; return !shows || (shows === 'senior' ? isSeniorFriendly(p) : shows.includes(p.type)); };

/** Organic: nature hero, sub-category photo tabs, why-organic band, wellness, the same listings as Buy, closing call to action. */
export function OrganicView() {
  const router = useRouter();
  // The open tab lives in `?sub=`, so the top-bar Organic menu, tabs and shared links all agree.
  const sub = organicSub(useSearchParams().get('sub'))[0];
  const page = useOrganicPage();
  const copy = useMemo(() => organicCopy(DESIGN, page), [page]);
  const [q, setQ] = useState('');
  const [budget, setBudget] = useState(1000);
  const [bhk, setBhk] = useState('any');
  const [sort, setSort] = useState<Sort>('relevance');
  const listRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const shownSub = useRef(sub);
  // Every live listing (for sale and upcoming), grouped into the organic tabs on the client.
  const query = useProperties({ limit: 100 });
  const all = useMemo(() => query.data?.items ?? [], [query.data]);
  const S = organicSub(sub);
  const term = q.trim().toLowerCase();

  let list = all.filter((p) => inSub(p, sub));
  if (term) list = list.filter((p) => [p.title, propertyLocation(p), typeLabel(p.type)].join(' ').toLowerCase().includes(term));
  if (bhk !== 'any') list = list.filter((p) => (bhk === '4' ? propertyBhk(p) >= 4 : propertyBhk(p) === Number(bhk)));
  if (budget < 1000) list = list.filter((p) => currentPrice(p) <= budget * 100000);
  if (sort === 'low') list = [...list].sort((a, b) => currentPrice(a) - currentPrice(b));
  if (sort === 'high') list = [...list].sort((a, b) => currentPrice(b) - currentPrice(a));
  if (sort === 'area') list = [...list].sort((a, b) => propertyArea(b) - propertyArea(a));
  const count = (k: string) => all.filter((p) => inSub(p, k)).length;
  const cities = [...new Set(list.map(propertyCity).filter(Boolean))];
  const toList = () => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const setSub = (k: string) => { shownSub.current = k; window.history.replaceState(null, '', `/organic?sub=${k}`); };
  // Picking a category photo filters, then scrolls down to its listings.
  const openSub = (k: string) => { setSub(k); toList(); };
  // A tab picked from the top-bar menu while this page is open scrolls to its listings too.
  useEffect(() => {
    if (shownSub.current === sub) return undefined;
    shownSub.current = sub;
    const t = setTimeout(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
    return () => clearTimeout(t);
  }, [sub]);
  const loading = query.loading && !query.data;

  return (
    <div style={{ background: OG.cream }}>
      {/* hero */}
      <div className="relative overflow-hidden h-[780px] sm:h-[680px] lg:h-[640px]">
        <HeroVideo name="organic-hero-v3" poster="organic-hero-v3" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${OG.deep}F2 0%, ${OG.deep}D4 40%, rgba(20,83,45,.34) 72%, rgba(20,83,45,.1) 100%)` }}></div>
        {LEAVES.map(([x, y, sz, d, c], i) => <LeafShape key={i} className="absolute pointer-events-none" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, color: c, opacity: 0.55, animation: `leafDrift ${6 + i}s ease-in-out ${d}s infinite` }} />)}
        <div className="relative h-full mx-auto w-full max-w-[1280px] px-6 sm:px-12 lg:px-16 flex flex-col justify-center pt-16 pb-24">
          <span className="self-start inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/15 text-white text-[12.5px] font-bold backdrop-blur"><Icon name="sprout" size={14} color="#BBF7D0" />{copy.badge}</span>
          <OrganicPitch titleClass="mt-6" headline={copy.headline} intro={copy.intro} />
          <div className="flex flex-wrap gap-3 mt-9">
            <button type="button" onClick={toList} className="h-12 px-6 rounded-lg bg-white text-[15px] font-bold flex items-center gap-2 hover:bg-emerald-50 transition" style={{ color: OG.deep }}>{copy.primaryLabel}<Icon name="arrow-down" size={17} color={OG.deep} /></button>
            <button type="button" onClick={() => router.push('/support/call')} className="h-12 px-6 rounded-lg border-2 border-white/80 text-white text-[15px] font-bold hover:bg-white/10 transition">{copy.secondaryLabel}</button>
          </div>
        </div>
        <svg viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" className="absolute bottom-0 left-0 w-full" style={{ height: 60 }}><path d="M0 48C240 8 480 8 720 40s480 40 720 0V80H0Z" fill={OG.cream} /></svg>
      </div>

      <div className={WRAP}>
        {/* sub-category photo tabs */}
        <section className="pt-8">
          <h2 className="text-[24px] font-extrabold tracking-tight" style={{ color: OG.deep }}>Find your organic space</h2>
          <p className="text-[14px] text-ink-700 mt-1">Residential, commercial, plots, farmhouses, apartments, villas and homes</p>
          <div ref={tabsRef} className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5" role="group" aria-label="Organic categories">
            {ORGANIC_SUBS.map(([k, l, img]) => { const on = sub === k; const n = loading ? '…' : `${count(k)} ${count(k) === 1 ? 'listing' : 'listings'}`; return (
              <button type="button" key={k} aria-pressed={on} aria-label={`${l}: ${n}, show them`} onClick={() => openSub(k)} className={cx('group relative rounded-2xl overflow-hidden aspect-[4/5] bg-ink-200 text-left transition', on ? 'ring-[3px] ring-emerald-700 ring-offset-2' : 'hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(20,83,45,.25)]')}>
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative design art */}
                <img src={designImg(img, true)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition duration-500 group-hover:scale-[1.06]" />
                <div className="absolute inset-0" style={{ background: on ? 'linear-gradient(180deg,rgba(21,128,61,.15) 20%,rgba(20,83,45,.9) 100%)' : 'linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.78) 100%)' }}></div>
                {on && <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white grid place-items-center"><Icon name="check" size={14} color={OG.leaf} strokeWidth={3} /></span>}
                <div className="absolute left-2.5 right-2.5 bottom-2.5 text-white"><div className="text-[14px] font-extrabold leading-tight">{l}</div><div className="text-[11.5px] font-semibold text-white/85 flex items-center gap-1">{n}<Icon name="arrow-right" size={12} color="#fff" /></div></div>
              </button>
            ); })}
          </div>
        </section>
      </div>

      {/* why organic */}
      <section className="mt-12 relative overflow-hidden" style={{ background: OG.sand }}>
        <LeafShape className="absolute -right-6 -top-6 pointer-events-none" style={{ width: 160, height: 160, color: '#D9F99D', opacity: 0.45 }} />
        <LeafShape className="absolute -left-8 bottom-0 pointer-events-none" style={{ width: 120, height: 120, color: '#BBF7D0', opacity: 0.5, transform: 'scaleX(-1)' }} />
        <div className={cx('relative py-12', WRAP)}>
          <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-8 items-center">
            <div>
              <div className="text-[13px] font-bold flex items-center gap-1.5" style={{ color: OG.leaf }}><Icon name="leaf" size={15} color={OG.leaf} />Why organic</div>
              <h2 className="text-[30px] font-extrabold tracking-tight leading-tight mt-2" style={{ color: OG.deep }}>{copy.whyTitle}</h2>
              <p className="text-[15px] text-ink-700 leading-relaxed mt-3">{copy.whyText}</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {copy.why.map(([ic, t, d]) => (
                <div key={t} className="rounded-2xl bg-white/80 backdrop-blur p-4 border border-white">
                  <div className="w-11 h-11 rounded-full grid place-items-center" style={{ background: OG.mint }}><Icon name={ic} size={20} color={OG.leaf} /></div>
                  <div className="text-[14.5px] font-extrabold mt-3" style={{ color: OG.deep }}>{t}</div>
                  <div className="text-[12.5px] text-ink-700 mt-0.5 leading-snug">{d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* wellness built in: air & water monitoring + healthy-home features */}
      <div className={WRAP}>
        <section className="pt-14">
          <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-8 items-start">
            <div>
              <div className="text-[13px] font-bold flex items-center gap-1.5" style={{ color: OG.leaf }}><Icon name="heart-pulse" size={15} color={OG.leaf} />Wellness built in</div>
              <h2 className="text-[30px] font-extrabold tracking-tight leading-tight mt-2" style={{ color: OG.deep }}>{copy.wellnessTitle}</h2>
              <p className="text-[15px] text-ink-700 leading-relaxed mt-3 max-w-[560px]">{copy.wellnessText}</p>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-4 mt-6">
                {copy.wellness.map(([ic, t, d]) => (
                  <div key={t} className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full grid place-items-center shrink-0" style={{ background: OG.mint }}><Icon name={ic} size={18} color={OG.leaf} /></div>
                    <div className="min-w-0"><div className="text-[14.5px] font-extrabold" style={{ color: OG.deep }}>{t}</div><div className="text-[13px] text-ink-700 leading-snug mt-0.5">{d}</div></div>
                  </div>
                ))}
              </div>
            </div>

            {/* home health monitor — CMS sample values only when showSample is on */}
            {(() => {
              const m = page?.monitor;
              const show = !!m?.showSample;
              const v = m?.values ?? {};
              const title = m?.title?.trim() || 'Home health monitor';
              const label = m?.label?.trim() || 'Sample reading';
              const aqi = v.aqi;
              return (
            <div className="rounded-3xl bg-white border border-ink-200 shadow-[0_14px_40px_-12px_rgba(20,83,45,.35)] p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2"><span className="relative flex w-2.5 h-2.5"><span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-70 pulse-ring"></span><span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-emerald-500"></span></span><span className="text-[15px] font-extrabold text-ink-900">{title}</span></div>
                {show ? <span className="text-[11.5px] font-bold text-ink-600 bg-ink-100 rounded-full px-2.5 py-1 whitespace-nowrap">{label}</span> : null}
              </div>
              {show ? (
                <>
              <div className="mt-5 rounded-2xl p-4" style={{ background: OG.soft }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Icon name="wind" size={18} color={OG.leaf} /><span className="text-[14px] font-bold text-ink-900">Indoor air</span></div>
                  {aqi != null ? <span className="text-[13px] font-extrabold" style={{ color: OG.leaf }}>AQI {aqi}</span> : null}
                </div>
                <div className="mt-3 h-2 rounded-full overflow-hidden flex" aria-hidden="true">
                  <div className="h-full bg-emerald-500" style={{ width: '20%' }}></div><div className="h-full bg-lime-400" style={{ width: '20%' }}></div><div className="h-full bg-amber-400" style={{ width: '20%' }}></div><div className="h-full bg-orange-500" style={{ width: '20%' }}></div><div className="h-full bg-rose-600" style={{ width: '20%' }}></div>
                </div>
                {aqi != null ? <div className="relative h-0" aria-hidden="true"><span className="absolute -top-3.5 w-1 h-5 rounded bg-ink-900" style={{ left: `${Math.min(95, Math.max(2, (aqi / 500) * 100))}%` }}></span></div> : null}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                  {([['PM2.5', v.pm25, 'µg/m³'], ['CO₂', v.co2, 'ppm'], ['Humidity', v.humidity, '%'], ['Temp', v.temperature, '°C']] as const).filter(([, val]) => val != null).map(([k, val, u]) => (
                    <div key={k} className="rounded-xl bg-white p-2.5"><div className="text-[11.5px] text-ink-600">{k}</div><div className="text-[16px] font-extrabold text-ink-900">{val}<span className="text-[11px] font-semibold text-ink-600 ml-0.5">{u}</span></div></div>
                  ))}
                </div>
              </div>
              <div className="mt-3 rounded-2xl p-4 bg-sky-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Icon name="droplet" size={18} color="#0369A1" /><span className="text-[14px] font-bold text-ink-900">Drinking water</span></div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {([['TDS', v.tds, 'ppm'], ['pH', v.ph, ''], ['Hardness', v.hardness, '']] as const).filter(([, val]) => val != null).map(([k, val, u]) => (
                    <div key={k} className="rounded-xl bg-white p-2.5"><div className="text-[11.5px] text-ink-600">{k}</div><div className="text-[16px] font-extrabold text-ink-900">{val}{u ? <span className="text-[11px] font-semibold text-ink-600 ml-0.5">{u}</span> : null}</div></div>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-start gap-2 text-[12.5px] text-ink-700"><Icon name="bell" size={14} color={OG.leaf} className="mt-0.5 shrink-0" />You get an alert on your phone if any reading goes out of the healthy range.</div>
                </>
              ) : (
                <p className="mt-5 rounded-2xl bg-ink-50 px-4 py-8 text-center text-[14px] text-ink-600">Live air and water readings appear here once sensors are installed in your home.</p>
              )}
            </div>
              );
            })()}
          </div>
        </section>
      </div>

      {/* listings */}
      <div className={WRAP}>
        <section ref={listRef} className="pt-12 scroll-mt-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[24px] font-extrabold tracking-tight" style={{ color: OG.deep }}>{sub === 'all' ? 'All listings' : `${S[1]} listings`}</h2>
              <p className="text-[14px] text-ink-700 mt-1"><b className="text-ink-900">{loading ? '…' : list.length}</b> {list.length === 1 ? 'property' : 'properties'}{cities.length === 1 ? ` in ${cities[0]}` : ''}</p>
              <button type="button" onClick={() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="mt-1.5 text-[13px] font-bold flex items-center gap-1 hover:underline" style={{ color: OG.leaf }}><Icon name="arrow-up" size={14} color={OG.leaf} />Back to categories</button>
            </div>
            <div className="flex flex-wrap gap-1.5">{ORGANIC_SUBS.map(([k, l]) => <button type="button" key={k} onClick={() => setSub(k)} aria-pressed={sub === k} className={cx('h-8 px-3 rounded-full text-[12.5px] font-bold border transition', sub === k ? 'text-white border-transparent' : 'bg-white text-ink-800 border-ink-200 hover:border-ink-400')} style={sub === k ? { background: OG.leaf } : undefined}>{l}</button>)}</div>
          </div>

          <div className="mt-5 rounded-2xl bg-white border border-ink-200 p-3 flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 h-10 pl-3.5 pr-2 rounded-lg border border-ink-300 focus-within:border-emerald-600 w-full sm:w-[280px]">
              <label htmlFor="og-q" className="sr-only">Locality or project</label>
              <input id="og-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Locality or project" className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-ink-900 placeholder:text-ink-500" />
              <Icon name="search" size={17} color="#334155" />
            </div>
            <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-ink-300 text-[13.5px] font-bold text-ink-900">Max price
              <select value={budget} onChange={(e) => setBudget(+e.target.value)} className="bg-transparent outline-none font-bold cursor-pointer">
                {BUDGETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Bedrooms">{BEDS.map(([v, l]) => <button type="button" key={v} onClick={() => setBhk(v)} aria-pressed={bhk === v} className={cx('h-10 min-w-[40px] px-2.5 rounded-lg text-[13px] font-bold border transition', bhk === v ? 'text-white border-transparent' : 'border-ink-300 text-ink-900 hover:border-ink-900')} style={bhk === v ? { background: OG.leaf } : undefined}>{l}{v !== 'any' ? ' BHK' : ''}</button>)}</div>
            <label className="ml-auto flex items-center gap-1.5 text-[13.5px] font-bold" style={{ color: OG.mid }}>Sort:
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="bg-transparent outline-none font-bold cursor-pointer" style={{ color: OG.mid }}>
                <option value="relevance">Relevance</option><option value="low">Price (low to high)</option><option value="high">Price (high to low)</option><option value="area">Largest area</option>
              </select>
            </label>
          </div>

          {loading ? <div className="mt-5"><Loading label="Loading listings" /></div>
            : query.error ? <div className="mt-5"><ErrorState message={query.error} onRetry={query.reload} /></div>
            : list.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mt-5">
                {list.map((p) => <PropCard key={p._id} p={p} />)}
              </div>
            ) : (
              <div className="text-center py-14 mt-5 rounded-2xl border border-dashed" style={{ borderColor: '#86EFAC', background: OG.soft }}>
                <span className="inline-block"><Icon name="sprout" size={30} color={OG.leaf} /></span>
                <div className="text-[15px] font-bold text-ink-900 mt-3">No listings here yet</div>
                <p className="text-[13px] text-ink-700 mt-1">Try another category, a wider budget or fewer filters.</p>
              </div>
            )}
        </section>

        {/* closing call to action */}
        <section className="pt-14">
          <div className="relative overflow-hidden rounded-3xl p-8 lg:p-10 text-white" style={{ background: `linear-gradient(120deg, ${OG.deep}, ${OG.leaf})` }}>
            <LeafShape className="absolute -right-4 -bottom-6 pointer-events-none" style={{ width: 200, height: 200, color: '#4ADE80', opacity: 0.25 }} />
            <div className="relative max-w-[640px]">
              <h2 className="text-[28px] font-extrabold tracking-tight leading-tight">{copy.closingTitle}</h2>
              <p className="text-white/90 text-[15px] mt-2">{copy.closingText}</p>
              <div className="flex flex-wrap gap-3 mt-6">
                <button type="button" onClick={() => router.push('/support/call')} className="h-11 px-5 rounded-lg bg-white text-[14.5px] font-bold hover:bg-emerald-50 transition flex items-center gap-2" style={{ color: OG.deep }}><Icon name="phone" size={16} color={OG.deep} />{copy.closingPrimary}</button>
                <button type="button" onClick={() => router.push('/browse?all=1')} className="h-11 px-5 rounded-lg border-2 border-white/80 text-white text-[14.5px] font-bold hover:bg-white/10 transition">{copy.closingSecondary}</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
