'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Empty } from '../ui/Card';
import { CatTile, PropCard } from '../ui/PropCard';
import { HeroVideo } from '../ui/HeroVideo';
import { OrganicPitch } from '../property/OrganicPitch';
import { Loading, ErrorState } from '../ui/StateViews';
import { useProperties } from '../../hooks/useProperties';
import { useCatalogRefresh } from '../../lib/realtime';
import { useContent } from '../../hooks/useContent';
import { useSession } from '../../context/SessionContext';
import { PROPERTY_TYPES, buyTypeHref, designImg, typeLabel } from '../../lib/catalog';
import { activeOffer, offerPrice, propertyArea, propertyBhk, propertyCity, propertyLocality, propertyPhotos } from '../../lib/property';
import { cx, formatINR } from '../../lib/format';
import { reducedMotion } from '../../lib/motion';
import type { ContentItem } from '../../types/misc';
import type { Property } from '../../types/property';

const WRAP = 'mx-auto w-full max-w-[1280px] px-6 lg:px-10';
const HERO_COPY = 'relative h-full mx-auto w-full max-w-[1280px] px-6 sm:px-16 lg:px-24 flex flex-col justify-center pt-20 pb-16';
const HERO_CHIPS = ['Adyar', 'Velachery', 'OMR', 'ECR', 'Anna Nagar'];
const HERO_SLIDES = ['Organic', 'Buy & Sell'];
const ORGANIC_CHIPS: Array<[string, string]> = [['wind', 'Clean air'], ['droplet', 'Pure water'], ['sun', 'Natural light'], ['flower-2', 'Calm spaces']];
/** Slide colours from the design, cycled when a CMS banner does not set `metadata.color`. */
const OFFER_SOLIDS = ['#0B3B8C', '#312E81', '#115E59', '#9A3412', '#1E293B', '#3F6212'];
const browseAll = '/browse?all=1';

const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function RoundBtn({ label, icon, onClick, size = 18 }: { label: string; icon: string; onClick: () => void; size?: number }) {
  return <button type="button" onClick={onClick} aria-label={label} className="w-10 h-10 rounded-full border border-ink-300 grid place-items-center hover:border-ink-900 transition"><Icon name={icon} size={size} color="#0F172A" /></button>;
}

function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-5">
      <div>
        <h2 className="text-[24px] font-extrabold tracking-tight text-ink-900">{title}</h2>
        {sub && <p className="text-[14px] text-ink-700 mt-1">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function SeeAll({ label, href }: { label: string; href: string }) {
  const router = useRouter();
  return <button type="button" onClick={() => router.push(href)} className="text-[14px] font-bold text-brand-700 hover:underline flex items-center gap-1 shrink-0">{label}<Icon name="arrow-right" size={16} /></button>;
}

/** "Offers for you" — published CMS `banner` items (GET /content?section=banner); hidden when none are published. */
function OffersCarousel({ items }: { items: ContentItem[] }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [pos, setPos] = useState({ i: 0, n: items.length });

  const slideW = () => { const el = ref.current; const first = el?.children[0] as HTMLElement | undefined; return first ? first.offsetWidth + 20 : 1; };
  const sync = () => {
    const el = ref.current;
    if (!el || !el.children.length) return;
    const w = slideW();
    const per = Math.max(1, Math.round((el.clientWidth + 20) / w));
    setPos({ i: Math.min(items.length - per, Math.round(el.scrollLeft / w)), n: Math.max(1, items.length - per + 1) });
  };
  const step = (dir: number) => {
    const el = ref.current;
    if (!el) return;
    const w = slideW();
    const max = el.scrollWidth - el.clientWidth;
    const to = dir > 0 ? (el.scrollLeft >= max - 4 ? 0 : Math.min(max, el.scrollLeft + w)) : (el.scrollLeft <= 4 ? max : Math.max(0, el.scrollLeft - w));
    el.scrollTo({ left: to, behavior: 'smooth' });
  };
  const goTo = (i: number) => { const el = ref.current; if (el) el.scrollTo({ left: Math.min(el.scrollWidth - el.clientWidth, i * slideW()), behavior: 'smooth' }); };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => sync());
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync only reads the ref and item count
  }, [items.length]);

  useEffect(() => {
    if (reducedMotion() || paused || stopped || items.length < 2) return undefined;
    const t = setInterval(() => { if (!document.hidden) step(1); }, 4500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- step only reads the ref
  }, [paused, stopped, items.length]);

  const open = (target?: string) => {
    if (!target) return;
    if (/^https?:\/\//i.test(target)) window.open(target, '_blank', 'noopener,noreferrer');
    else router.push(target.startsWith('/') ? target : `/${target}`);
  };

  return (
    <section className="pt-10" aria-label="Offers" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false); }}>
      <SectionTitle title="Offers for you" sub="Limited-time deals on Builtglory homes, plus NRI and senior citizen offers"
        action={items.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <RoundBtn label={stopped ? 'Play offers' : 'Pause offers'} icon={stopped ? 'play' : 'pause'} size={15} onClick={() => setStopped((v) => !v)} />
            <RoundBtn label="Previous offer" icon="chevron-left" onClick={() => step(-1)} />
            <RoundBtn label="Next offer" icon="chevron-right" onClick={() => step(1)} />
          </div>
        )} />
      <div ref={ref} onScroll={sync} className="flex gap-5 overflow-x-auto hide-scroll" style={{ scrollSnapType: 'x mandatory' }}>
        {items.map((o, i) => {
          const solid = typeof o.metadata?.color === 'string' ? o.metadata.color : OFFER_SOLIDS[i % OFFER_SOLIDS.length]!;
          const tag = o.category || (typeof o.metadata?.tag === 'string' ? o.metadata.tag : '') || 'Offer';
          return (
            <div key={o._id} className="shrink-0 w-full lg:w-[calc((100%-20px)/2)]" style={{ scrollSnapAlign: 'start', minWidth: 0 }} aria-roledescription="slide" aria-label={`Offer ${i + 1} of ${items.length}: ${o.title}`}>
              <div className="group relative h-[248px] rounded-2xl overflow-hidden grid sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" style={{ background: solid }}>
                {o.imageUrl && (
                  <div className="absolute inset-0 sm:relative sm:inset-auto sm:order-2 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element -- CMS banner image (arbitrary URL) */}
                    <img src={o.imageUrl} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition duration-700 group-hover:scale-[1.05]" />
                    <div className="absolute inset-0 sm:hidden" style={{ background: `linear-gradient(90deg, ${solid} 35%, transparent 140%)`, opacity: 0.92 }}></div>
                    <div className="hidden sm:block absolute inset-y-0 left-0 w-16" style={{ background: `linear-gradient(90deg, ${solid}, transparent)` }}></div>
                  </div>
                )}
                <div className={cx('relative sm:order-1 flex flex-col p-6 lg:p-7 min-w-0', !o.imageUrl && 'sm:col-span-2')}>
                  <span className="self-start inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/15 text-white text-[11.5px] font-bold"><Icon name="sparkles" size={12} color="#FDE68A" />{tag}</span>
                  <h3 className="text-white text-[22px] font-extrabold leading-[1.15] tracking-tight mt-3 line-clamp-2">{o.title}</h3>
                  {o.excerpt && <p className="text-white/90 text-[13.5px] leading-snug mt-2 line-clamp-2">{o.excerpt}</p>}
                  <div className="mt-auto pt-4 flex items-center gap-3">
                    {o.cta?.target && <button type="button" onClick={() => open(o.cta?.target)} className="h-10 px-4 rounded-lg bg-white text-ink-900 text-[13.5px] font-bold hover:bg-ink-100 transition flex items-center gap-1.5 whitespace-nowrap">{o.cta.label || 'View offer'}<Icon name="arrow-right" size={15} color="#0F172A" /></button>}
                    <span className="text-[11px] text-white/80 whitespace-nowrap">T&amp;C apply</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {pos.n > 1 && (
        <div className="flex items-center justify-center gap-2 mt-5">
          {Array.from({ length: pos.n }, (_, i) => (
            <button type="button" key={i} onClick={() => goTo(i)} aria-label={`Go to offer ${i + 1}`} aria-current={pos.i === i ? 'true' : undefined} className={cx('h-2 rounded-full transition-all', pos.i === i ? 'w-6 bg-brand-600' : 'w-2 bg-ink-300 hover:bg-ink-400')}></button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Tall launch card for the "Upcoming launches" carousel. */
function LaunchCard({ p, now }: { p: Property; now: number }) {
  const router = useRouter();
  const { favorites, toggleFavorite } = useSession();
  const saved = favorites.has(p._id);
  const photo = propertyPhotos(p)[0];
  const offer = activeOffer(p);
  const dealPrice = offerPrice(p);
  const bhk = propertyBhk(p);
  const area = propertyArea(p);
  const days = p.launchDate ? Math.max(0, Math.ceil((Date.parse(p.launchDate) - now) / 86400000)) : null;
  return (
    <div className="shrink-0 w-[290px] sm:w-[360px]" style={{ scrollSnapAlign: 'start', minWidth: 0 }}>
      <div className="group relative h-[440px] rounded-xl overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,.18)] bg-gradient-to-br from-slate-500 to-slate-700">
        {/* eslint-disable-next-line @next/next/no-img-element -- listing photo (arbitrary S3 URL) */}
        {photo && <img src={photo} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition duration-700 group-hover:scale-[1.05]" />}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(0,0,0,.1) 0%,rgba(0,0,0,0) 30%,rgba(0,0,0,.88) 100%)' }}></div>
        <button type="button" onClick={() => router.push(`/properties/${p._id}`)} aria-label={`View ${p.title}`} className="absolute inset-0 z-0"></button>
        {p.launchDate && <div className="absolute top-4 left-0 bg-amber-400 text-ink-900 text-[12.5px] font-extrabold pl-3 pr-4 py-1.5 rounded-r-full flex items-center gap-1.5 shadow pointer-events-none"><Icon name="calendar" size={14} color="#0F172A" />Launching {fmtDate(p.launchDate)}</div>}
        {days !== null && <div className="absolute top-4 right-4 bg-white rounded-lg px-2.5 py-1.5 text-center shadow pointer-events-none"><div className="text-[22px] font-extrabold text-ink-900 leading-none">{days}</div><div className="text-[10.5px] font-bold text-ink-700 uppercase tracking-wide mt-0.5">days left</div></div>}
        <div className="absolute left-0 right-0 bottom-0 p-5 text-white pointer-events-none">
          <div className="text-[12.5px] font-semibold text-white/85">{[typeLabel(p.type), propertyLocality(p)].filter(Boolean).join(' · ')}</div>
          <h3 className="text-[21px] font-extrabold leading-tight mt-1">{p.title}</h3>
          {(bhk > 0 || area > 0) && <div className="text-[13px] text-white/85 mt-1">{bhk > 0 ? `${bhk} BHK · ` : ''}{area > 0 ? `${area.toLocaleString('en-IN')} sqft` : ''}</div>}
          <div className="flex items-end justify-between gap-3 mt-4">
            <div><div className="text-[11.5px] text-white/80">{offer ? offer.label : 'Starting at'}</div><div className="flex items-baseline gap-2"><span className="text-[24px] font-extrabold leading-tight">{formatINR(dealPrice ?? p.price)}</span>{dealPrice && <s className="text-[13px] text-white/75">{formatINR(p.price)}</s>}</div></div>
            {/* No launch-alert endpoint exists; saving keeps the launch in Saved Properties (POST /properties/:id/save). */}
            <button type="button" onClick={() => toggleFavorite(p._id)} aria-pressed={saved} className={cx('pointer-events-auto relative z-10 h-10 px-4 rounded-lg text-[13.5px] font-bold flex items-center gap-1.5 transition', saved ? 'bg-emerald-600 text-white' : 'bg-white text-ink-900 hover:bg-ink-100')}>
              <Icon name={saved ? 'check' : 'heart'} size={15} color={saved ? '#fff' : '#0F172A'} />{saved ? 'Saved' : 'Save launch'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function UpcomingLaunches({ items }: { items: Property[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [now] = useState(() => Date.now());
  const slide = (dir: number) => { const el = ref.current; if (el) el.scrollBy({ left: dir * Math.max(320, el.clientWidth * 0.8), behavior: 'smooth' }); };
  const sorted = [...items].sort((a, b) => (a.launchDate ? Date.parse(a.launchDate) : Infinity) - (b.launchDate ? Date.parse(b.launchDate) : Infinity));
  return (
    <section className="pt-14">
      <SectionTitle title="Upcoming launches" sub="Be first in line. Save a launch to keep it in your list."
        action={<div className="flex gap-2 shrink-0"><RoundBtn label="Previous launches" icon="chevron-left" onClick={() => slide(-1)} /><RoundBtn label="Next launches" icon="chevron-right" onClick={() => slide(1)} /></div>} />
      <div ref={ref} tabIndex={0} aria-label="Upcoming launches" onKeyDown={(e) => { if (e.key === 'ArrowRight') slide(1); if (e.key === 'ArrowLeft') slide(-1); }}
        className="flex gap-5 overflow-x-auto hide-scroll pb-3 -mx-1 px-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded-xl" style={{ scrollSnapType: 'x mandatory' }}>
        {sorted.map((p) => <LaunchCard key={p._id} p={p} now={now} />)}
      </div>
    </section>
  );
}

const SERVICE_CARDS: Array<[img: string, title: string, desc: string, cta: string, href: string]> = [
  ['in-living', 'Buy a home', 'Every Builtglory home passes legal, title and site checks before it is listed. Find yours with zero brokerage.', 'Browse homes', browseAll],
  ['p5', 'Sell a home', 'Builtglory buys directly from you. Get a verified offer, a clear timeline and escrow-protected payment.', 'See your options', '/sell'],
  ['nri', 'NRI Services', 'Buying from abroad? Browse every home, then choose: manage it yourself, or hand it over to Builtglory for maintenance.', 'Browse as NRI', '/browse?nri=1'],
];

/** Home: organic / buy-and-sell video hero with search, offers, categories, featured, upcoming launches, all homes, Buy/Sell/NRI cards. */
export function Dashboard() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const query = useProperties({ limit: 24 });
  const featuredQ = useProperties({ featured: true, upcoming: false, limit: 4 });
  const upcomingQ = useProperties({ upcoming: true, limit: 12 });
  const banners = useContent('banner');
  useCatalogRefresh(() => {
    query.reload();
    featuredQ.reload();
    upcomingQ.reload();
  });
  const items = query.data?.items ?? [];
  // For-sale listings first, upcoming launches after them (design order).
  const all = [...items.filter((p) => !p.isUpcoming), ...items.filter((p) => p.isUpcoming)];
  const total = query.data?.meta.total ?? all.length;
  const cities = [...new Set(all.map(propertyCity).filter(Boolean))];
  const featured = featuredQ.data?.items ?? [];
  const upcoming = upcomingQ.data?.items ?? [];
  const offers = banners.data ?? [];

  const search = (e: FormEvent) => { e.preventDefault(); const t = q.trim(); router.push(t ? `/browse?search=${encodeURIComponent(t)}` : browseAll); };

  // Hero carousel: auto-advances every 7 s, holds while hovered/focused, stays still for reduced motion.
  const [heroSlide, setHeroSlide] = useState(0);
  const [heroHold, setHeroHold] = useState(false);
  useEffect(() => {
    if (reducedMotion() || heroHold) return undefined;
    const t = setInterval(() => { if (!document.hidden) setHeroSlide((i) => (i + 1) % HERO_SLIDES.length); }, 7000);
    return () => clearInterval(t);
  }, [heroHold]);

  return (
    <div>
      {/* hero: two slides, same size — Organic promotion first, then Buy & Sell with search */}
      <div className="relative overflow-hidden h-[760px] sm:h-[660px] lg:h-[620px]" aria-roledescription="carousel" aria-label="Featured"
        onMouseEnter={() => setHeroHold(true)} onMouseLeave={() => setHeroHold(false)} onFocus={() => setHeroHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeroHold(false); }}>
        {/* slide 1: organic promotion */}
        <div className={cx('absolute inset-0 transition-opacity duration-700', heroSlide === 0 ? 'opacity-100 z-[2]' : 'opacity-0 z-[1] pointer-events-none')} aria-hidden={heroSlide !== 0} aria-roledescription="slide" aria-label="1 of 2: Organic homes">
          <HeroVideo name="organic-hero-v3" poster="organic-hero-v3" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(20,83,45,.92) 0%, rgba(20,83,45,.8) 42%, rgba(20,83,45,.3) 72%, rgba(20,83,45,.05) 100%)' }}></div>
          <div className="absolute inset-x-0 bottom-0 h-28" style={{ background: 'linear-gradient(180deg, rgba(20,83,45,0), rgba(20,83,45,.45))' }}></div>
          <div className="absolute top-6 left-0 right-0 z-10 flex justify-center pointer-events-none">
            <span className="px-5 py-2 rounded-full bg-black/30 backdrop-blur text-white text-[16px] lg:text-[18px] font-extrabold tracking-tight inline-flex items-center gap-2" style={{ textShadow: '0 1px 6px rgba(0,0,0,.4)' }}><Icon name="sprout" size={18} color="#BBF7D0" />Builtglory Organic</span>
          </div>
          <div className={HERO_COPY}>
            <OrganicPitch textClass="font-medium" />
            <div className="flex flex-wrap gap-2.5 mt-7">
              {ORGANIC_CHIPS.map(([ic, t]) => (
                <span key={t} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/15 backdrop-blur text-white text-[13px] font-semibold"><Icon name={ic} size={14} color="#BBF7D0" />{t}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 mt-8">
              <button type="button" onClick={() => router.push('/organic')} tabIndex={heroSlide === 0 ? 0 : -1} className="h-12 px-6 rounded-lg bg-white text-[15px] font-bold flex items-center gap-2 hover:bg-emerald-50 transition" style={{ color: '#14532D' }}>Explore organic homes<Icon name="arrow-right" size={17} color="#14532D" /></button>
              <button type="button" onClick={() => router.push('/support/call')} tabIndex={heroSlide === 0 ? 0 : -1} className="h-12 px-6 rounded-lg border-2 border-white/85 text-white text-[15px] font-bold hover:bg-white/10 transition">Contact an expert</button>
            </div>
          </div>
        </div>

        {/* slide 2: buy & sell */}
        <div className={cx('absolute inset-0 transition-opacity duration-700', heroSlide === 1 ? 'opacity-100 z-[2]' : 'opacity-0 z-[1] pointer-events-none')} aria-hidden={heroSlide !== 1} aria-roledescription="slide" aria-label="2 of 2: Buy and sell">
          <HeroVideo name="hero-v2" poster="hero-poster" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.45))' }}></div>
          <div className="absolute inset-x-0 bottom-0 h-28" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.35))' }}></div>
          <div className="absolute top-6 left-0 right-0 z-10 flex justify-center pointer-events-none">
            <span className="px-5 py-2 rounded-full bg-black/40 backdrop-blur text-white text-[16px] lg:text-[18px] font-extrabold tracking-tight" style={{ textShadow: '0 1px 6px rgba(0,0,0,.4)' }}>Buy &amp; Sell Property</span>
          </div>
          <div className={HERO_COPY}>
            <h2 className="text-white text-[44px] lg:text-[58px] leading-[1.1] font-extrabold tracking-tight max-w-[760px]" style={{ textShadow: '0 2px 14px rgba(0,0,0,.35)' }}>Buy smart.<br />Sell fast.</h2>
            <p className="text-white text-[17px] lg:text-[19px] leading-[1.8] font-medium mt-6 max-w-[600px]" style={{ textShadow: '0 1px 8px rgba(0,0,0,.45)' }}>Verified homes to buy. Direct offers when you sell. Zero brokerage, every time.</p>
            <form onSubmit={search} className="mt-8 w-full max-w-[620px] h-[60px] bg-white rounded-lg shadow-[0_8px_28px_rgba(0,0,0,.28)] flex items-center pl-5 pr-2">
              <label htmlFor="hero-q" className="sr-only">Search homes</label>
              <input id="hero-q" value={q} onChange={(e) => setQ(e.target.value)} tabIndex={heroSlide === 1 ? 0 : -1} placeholder="Enter a locality or project" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-ink-900 placeholder:text-ink-500" />
              <button type="submit" aria-label="Search" tabIndex={heroSlide === 1 ? 0 : -1} className="w-11 h-11 grid place-items-center rounded-lg hover:bg-ink-100 transition"><Icon name="search" size={22} color="#0F172A" /></button>
            </form>
            <div className="flex flex-wrap gap-2.5 mt-6">
              {HERO_CHIPS.map((l) => (
                <button key={l} type="button" tabIndex={heroSlide === 1 ? 0 : -1} onClick={() => router.push(`/browse?search=${encodeURIComponent(l)}`)} className="h-8 px-3.5 rounded-full bg-black/45 backdrop-blur text-white text-[12.5px] font-semibold hover:bg-black/60 transition">{l}</button>
              ))}
            </div>
          </div>
        </div>

        {/* slide controls */}
        <div className="absolute bottom-5 left-0 right-0 z-10 flex items-center justify-center gap-2">
          {HERO_SLIDES.map((l, i) => (
            <button type="button" key={l} onClick={() => setHeroSlide(i)} aria-label={`Show slide ${i + 1}: ${l}`} aria-current={heroSlide === i ? 'true' : undefined} className={cx('h-2.5 rounded-full transition-all', heroSlide === i ? 'w-8 bg-white' : 'w-2.5 bg-white/55 hover:bg-white/80')}></button>
          ))}
        </div>
        <button type="button" onClick={() => setHeroSlide((i) => (i + 1) % HERO_SLIDES.length)} aria-label="Previous slide" className="hidden md:grid absolute left-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/30 backdrop-blur place-items-center hover:bg-black/50 transition"><Icon name="chevron-left" size={22} color="#fff" /></button>
        <button type="button" onClick={() => setHeroSlide((i) => (i + 1) % HERO_SLIDES.length)} aria-label="Next slide" className="hidden md:grid absolute right-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/30 backdrop-blur place-items-center hover:bg-black/50 transition"><Icon name="chevron-right" size={22} color="#fff" /></button>
      </div>

      <div className={WRAP}>
        {offers.length > 0 && <OffersCarousel items={offers} />}

        {/* categories */}
        <section className="pt-12">
          <h2 className="text-[24px] font-extrabold tracking-tight text-ink-900">Browse by category</h2>
          <p className="text-[14px] text-ink-700 mt-1">Every way to buy with Builtglory</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mt-5">
            {PROPERTY_TYPES.map((t) => <CatTile key={t.id} t={t} onClick={() => router.push(buyTypeHref(t.id))} />)}
          </div>
        </section>

        {/* featured */}
        {featured.length > 0 && (
          <section className="pt-14">
            <SectionTitle title="Featured properties" sub="Our highest-rated homes for sale right now" action={<SeeAll label="See all" href={browseAll} />} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featured.map((p) => <PropCard key={p._id} p={p} featured />)}
            </div>
          </section>
        )}

        {upcoming.length > 0 && <UpcomingLaunches items={upcoming} />}

        {/* all properties */}
        <section className="pt-14">
          <SectionTitle title={cities.length === 1 ? `All properties in ${cities[0]}` : 'All properties'}
            sub={`${total} ${total === 1 ? 'home or plot' : 'homes and plots'} · for sale and upcoming launches`}
            action={<SeeAll label="See all on map" href={browseAll} />} />
          {query.loading && !query.data ? <Loading label="Loading properties" />
            : query.error ? <ErrorState compact message={query.error} onRetry={query.reload} />
            : all.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {all.map((p) => <PropCard key={p._id} p={p} />)}
              </div>
            ) : <Empty icon="building-2" title="No properties yet" sub="New verified listings appear here as soon as they go live." />}
        </section>

        {/* buy / sell / nri */}
        <section className="pt-16">
          <div className="grid md:grid-cols-3 gap-6">
            {SERVICE_CARDS.map(([img, t, d, cta, href]) => (
              <div key={t} className="group bg-white rounded-lg overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,.12)] hover:shadow-[0_10px_30px_rgba(0,0,0,.16)] transition text-center flex flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative design art */}
                <div className="relative h-52 overflow-hidden bg-ink-200"><img src={designImg(img, true)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition duration-700 group-hover:scale-[1.05]" /></div>
                <div className="p-7 pt-6 flex-1 flex flex-col items-center">
                  <h3 className="text-[22px] font-extrabold tracking-tight text-ink-900">{t}</h3>
                  <p className="text-[14.5px] text-ink-700 mt-2 leading-relaxed flex-1">{d}</p>
                  <button type="button" onClick={() => router.push(href)} className="mt-6 h-11 px-6 rounded-lg border border-brand-600 text-brand-700 font-bold text-[14.5px] hover:bg-brand-50 transition">{cta}</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
