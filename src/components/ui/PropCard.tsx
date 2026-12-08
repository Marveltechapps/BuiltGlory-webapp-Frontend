'use client';

import { Fragment, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from './Icon';
import { PhotoPlaceholder } from './Photo';
import { cx, formatINR } from '../../lib/format';
import { catImg, typeByApi, typeLabel, type BytesStory } from '../../lib/catalog';
import { activeOffer, isVerified, offerPrice, pricePerSqft, propertyArea, propertyBhk, propertyCity, propertyLocality, propertyPhotos } from '../../lib/property';
import { useSession } from '../../context/SessionContext';
import type { Property } from '../../types/property';
import type { PropertyTypeOption } from '../../lib/catalog';

export function HeartBtn({ active, onClick, className = '' }: { active: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label={active ? 'Remove from saved' : 'Save property'} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cx('w-9 h-9 rounded-full grid place-items-center bg-white/95 shadow-sm hover:scale-110 transition', className)}>
      <Icon name="heart" size={16} color={active ? '#E11D48' : '#334155'} strokeWidth={active ? 2.4 : 2} style={{ fill: active ? '#E11D48' : 'transparent' }} />
    </button>
  );
}

export const zBadge = 'inline-flex items-center gap-1 h-6 px-2 rounded bg-white/95 text-ink-900 text-[11.5px] font-bold shadow-sm';

interface PropCardProps {
  p: Property;
  note?: string | null;
  featured?: boolean;
  hovered?: boolean;
  onHover?: (id: string | null) => void;
}

/** Listing card: photo on top, price first, facts line, address, listed-by. */
export function PropCard({ p, note, featured, hovered, onHover }: PropCardProps) {
  const router = useRouter();
  const { favorites, toggleFavorite } = useSession();
  const photos = propertyPhotos(p);
  const area = propertyArea(p);
  const bhk = propertyBhk(p);
  const rate = pricePerSqft(p);
  const up = !!p.isUpcoming;
  const saved = favorites.has(p._id);
  const offer = activeOffer(p);
  const dealPrice = offerPrice(p);
  const facts = [
    bhk > 0 && <span key="b"><b>{bhk}</b> bds</span>,
    area > 0 && <span key="a"><b>{area.toLocaleString('en-IN')}</b> sqft</span>,
    rate > 0 && <span key="r"><b>{formatINR(rate)}</b>/sqft</span>,
  ].filter(Boolean);
  const place = [p.title, propertyLocality(p), propertyCity(p)].filter(Boolean).join(', ');
  return (
    <div onClick={() => router.push(`/properties/${p._id}`)} onMouseEnter={onHover ? () => onHover(p._id) : undefined} onMouseLeave={onHover ? () => onHover(null) : undefined}
      className={cx('group bg-white rounded-lg overflow-hidden cursor-pointer transition', hovered ? 'shadow-[0_6px_20px_rgba(0,0,0,.2)]' : 'shadow-[0_2px_4px_rgba(0,0,0,.1)] hover:shadow-[0_6px_20px_rgba(0,0,0,.18)]')}>
      <PhotoPlaceholder tag={p._id} src={photos[0]} height={200} className="relative">
        <div className="absolute top-2.5 left-2.5 right-12 flex flex-wrap gap-1.5">
          {featured && <span className={zBadge}><Icon name="star" size={12} color="#D97706" style={{ fill: '#F59E0B' }} />Featured</span>}
          {up ? <span className={zBadge}><Icon name="rocket" size={12} color="#B45309" />Upcoming launch</span> : isVerified(p) && <span className={zBadge}><Icon name="badge-check" size={12} color="#047857" />Verified</span>}
          {offer ? <span className={zBadge}><Icon name="tag" size={12} color="#BE123C" />{offer.label}</span> : !up && p.isNegotiable && <span className={zBadge}>Negotiable</span>}
        </div>
        <button type="button" onClick={(e) => { e.stopPropagation(); toggleFavorite(p._id); }} aria-label={saved ? 'Remove from saved' : 'Save home'} className="absolute top-2 right-2 w-9 h-9 grid place-items-center hover:scale-110 transition">
          <Icon name="heart" size={24} color={saved ? '#E11D48' : '#fff'} strokeWidth={2.2} style={{ fill: saved ? '#E11D48' : 'rgba(0,0,0,.25)', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.4))' }} />
        </button>
      </PhotoPlaceholder>
      <div className="px-3 pt-2.5 pb-3">
        <div className="flex items-baseline gap-2 flex-wrap"><span className="text-[22px] font-extrabold text-ink-900 leading-tight">{formatINR(dealPrice ?? p.price)}</span>{dealPrice && <s className="text-[14px] text-ink-500">{formatINR(p.price)}</s>}</div>
        <div className="text-[13.5px] text-ink-900 mt-1 flex items-center flex-wrap gap-x-1.5">
          {facts.map((f, i) => <Fragment key={i}>{i > 0 && <span aria-hidden="true" className="text-ink-300">|</span>}{f}</Fragment>)}
          <span className="text-ink-700">- {typeLabel(p.type)} {up ? 'launching soon' : 'for sale'}</span>
        </div>
        <div className="text-[13.5px] text-ink-700 mt-0.5 truncate">{place}</div>
        {note && <div className="flex items-center gap-1 text-[12px] text-violet-700 font-semibold mt-1.5"><Icon name="accessibility" size={13} color="#6D28D9" />{note}</div>}
        <div className="text-[10.5px] text-ink-500 uppercase tracking-wide mt-2 truncate">Listed by Builtglory</div>
      </div>
    </div>
  );
}

/** Category tile — design photo with the name over a dark fade. */
export function CatTile({ t, onClick, active }: { t: PropertyTypeOption; onClick: () => void; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active ? true : undefined} className={cx('group relative rounded-lg overflow-hidden text-left aspect-[4/3] bg-ink-200 transition', active ? 'ring-[3px] ring-brand-600 ring-offset-2' : 'hover:shadow-[0_8px_22px_rgba(0,0,0,.22)]')}>
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative category art from the design, sized by the tile */}
      <img src={catImg(t.id)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition duration-500 group-hover:scale-[1.06]" />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.8) 100%)' }}></div>
      {active && <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-brand-600 grid place-items-center"><Icon name="check" size={14} color="#fff" strokeWidth={3} /></span>}
      <div className="absolute left-2.5 right-2.5 bottom-2 text-white">
        <div className="text-[14px] font-extrabold leading-tight" style={{ textShadow: '0 1px 3px rgba(0,0,0,.5)' }}>{t.label}</div>
        {t.sub && <div className="text-[11.5px] font-semibold text-white/90 leading-tight">{t.sub}</div>}
      </div>
    </button>
  );
}

/** Built Glory Bytes panel — compact on Buy results, full on the property page. */
export function BytesPanel({ b, compact }: { b: BytesStory; compact?: boolean }) {
  const [more, setMore] = useState(false);
  const showDesc = !compact || more;
  return (
    <div className="rounded-xl border p-5" style={{ background: b.tint, borderColor: b.border }}>
      <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: b.ink }}><Icon name="sparkles" size={13} color={b.ink} />Built Glory Bytes · {b.name}</div>
      <h2 className={cx('font-extrabold tracking-tight text-ink-900 mt-1.5 leading-tight', compact ? 'text-[18px]' : 'text-[22px]')}>{b.title}</h2>
      <p className={cx('text-ink-700 mt-1.5 leading-relaxed', compact ? 'text-[13px]' : 'text-[14.5px]', compact && !more && 'line-clamp-2')}>{b.line}</p>
      {b.stats && (
        <div className={cx('grid gap-2.5 mt-4', b.stats.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
          {b.stats.map(([v, l]) => <div key={l} className="rounded-lg bg-white border p-3" style={{ borderColor: b.border }}><div className="text-[20px] font-extrabold leading-none" style={{ color: b.ink }}>{v}</div><div className="text-[12px] text-ink-700 mt-1">{l}</div></div>)}
        </div>
      )}
      {showDesc ? (
        <div className={cx('grid gap-x-5 gap-y-3 mt-4', compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3')}>
          {b.points.map(([ic, t, d]) => (
            <div key={t} className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white border grid place-items-center shrink-0" style={{ borderColor: b.border }}><Icon name={ic} size={15} color={b.ink} /></div>
              <div className="min-w-0"><div className="text-[13.5px] font-bold text-ink-900">{t}</div><div className="text-[12.5px] text-ink-700 leading-snug">{d}</div></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5 mt-3.5">
          {b.points.map(([ic, t]) => <span key={t} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white border text-[12px] font-semibold text-ink-800" style={{ borderColor: b.border }}><Icon name={ic} size={12} color={b.ink} />{t}</span>)}
        </div>
      )}
      {compact && <button type="button" onClick={() => setMore((v) => !v)} className="mt-3 text-[12.5px] font-bold hover:underline" style={{ color: b.ink }}>{more ? 'Show less' : 'Read more'}</button>}
      {b.note && <p className="text-[11.5px] text-ink-500 mt-3">{b.note}</p>}
    </div>
  );
}

/** The design category id for a listing's backend type (for Bytes lookup). */
export const categoryIdOf = (p: Property) => typeByApi(p.type)?.id ?? null;
