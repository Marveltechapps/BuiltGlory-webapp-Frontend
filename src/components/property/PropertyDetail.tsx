'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { PhotoPlaceholder, CoverImg } from '../ui/Photo';
import { BytesPanel, PropCard, categoryIdOf, zBadge } from '../ui/PropCard';
import { Loading, PageError, PageLoading } from '../ui/StateViews';
import { useProperty, useSimilarProperties } from '../../hooks/useProperties';
import { useBack } from '../../hooks/useNavigation';
import { useBytesStories } from '../../hooks/useContent';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { supportContact, useAppConfig } from '../../context/AppConfigContext';
import { AddressMap } from '../ui/LiveMap';
import { amenityIcon, bytesFor, typeByApi, typeLabel } from '../../lib/catalog';
import { cx, dayMonthYear, emi, formatINR, timeAgo } from '../../lib/format';
import { advisorInitials, advisorName, advisorRating, advisorTel } from '../../lib/advisor';
import { activeOffer, directionsUrl, floorLabel, isVerified, mapsUrl, offerPrice, pricePerSqft, propertyArea, propertyBhk, propertyLocation, propertyPhotos, specRows, unitNumber } from '../../lib/property';
import { shareLink } from '../../lib/share';
import type { Property } from '../../types/property';

const H2 = 'text-[20px] font-extrabold tracking-tight text-ink-900 mb-4';
const MUTED = 'text-[14px] text-ink-700';

function Lightbox({ p, photos, img, setImg, onClose }: { p: Property; photos: string[]; img: number; setImg: (fn: (i: number) => number) => void; onClose: () => void }) {
  const count = Math.max(photos.length, 1);
  const next = () => setImg((i) => (i + 1) % count);
  const prev = () => setImg((i) => (i - 1 + count) % count);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setImg((i) => (i + 1) % count); if (e.key === 'ArrowLeft') setImg((i) => (i - 1 + count) % count); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, onClose, setImg]);
  return (
    <div className="fixed inset-0 z-[100] bg-black/95 flex flex-col fade-in" onClick={onClose}>
      <div className="flex items-center justify-between px-5 h-16 shrink-0 text-white">
        <div className="min-w-0"><div className="text-[14px] font-bold truncate">{p.title}</div><div className="text-[12px] text-white/70">{propertyLocation(p)}</div></div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold text-white/80">{photos.length ? img + 1 : 0} / {photos.length}</span>
          <button type="button" aria-label="Close photos" onClick={onClose} className="w-10 h-10 rounded-full bg-white/10 grid place-items-center hover:bg-white/20 transition"><Icon name="x" size={20} color="#fff" /></button>
        </div>
      </div>
      <div className="flex-1 relative grid place-items-center px-4 pb-4 min-h-0" onClick={(e) => e.stopPropagation()}>
        <PhotoPlaceholder tag={p._id + img} src={photos[img]} className="rounded-xl w-full h-full max-w-[1100px]" style={{ maxHeight: '100%' }} />
        {photos.length > 1 && <>
          <button type="button" aria-label="Previous photo" onClick={prev} className="absolute left-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 backdrop-blur grid place-items-center hover:bg-white/20 transition"><Icon name="chevron-left" size={26} color="#fff" /></button>
          <button type="button" aria-label="Next photo" onClick={next} className="absolute right-6 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 backdrop-blur grid place-items-center hover:bg-white/20 transition"><Icon name="chevron-right" size={26} color="#fff" /></button>
        </>}
      </div>
      <div className="shrink-0 flex gap-2 justify-center pb-6 px-4 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
        {photos.map((src, i) => (
          <button type="button" key={src + i} onClick={() => setImg(() => i)} aria-label={`Photo ${i + 1}`} className={cx('w-24 h-16 rounded-lg overflow-hidden ring-2 transition shrink-0', img === i ? 'ring-white' : 'ring-transparent opacity-50 hover:opacity-90')}>
            <PhotoPlaceholder tag={p._id + i} src={src} style={{ height: '100%' }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Collage cell spans for 0–5 photos (first photo always the big one). */
const cellClass = (n: number, i: number) => {
  if (n <= 1) return 'col-span-4 row-span-2';
  if (i === 0) return 'col-span-4 sm:col-span-2 row-span-2';
  const hide = 'hidden sm:block';
  if (n === 2) return cx(hide, 'col-span-2 row-span-2');
  if (n === 3) return cx(hide, 'col-span-2');
  if (n === 4 && i === 3) return cx(hide, 'col-span-2');
  return hide;
};

function SimilarHomes({ p }: { p: Property }) {
  const similar = useSimilarProperties(p, 3);
  if (similar.loading && !similar.data) return <Loading label="Loading similar homes" />;
  if (!similar.data || similar.data.length === 0) return <p className={MUTED}>No similar homes are listed right now.</p>;
  return <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{similar.data.map((s) => <PropCard key={s._id} p={s} />)}</div>;
}

/** Property page: photo collage, price & facts, sticky section nav, sticky contact column. */
export function PropertyDetail({ id }: { id: string }) {
  const router = useRouter();
  const back = useBack('/browse');
  const { favorites, toggleFavorite, requireAuth } = useSession();
  const { toast, toastError } = useToast();
  const contact = supportContact(useAppConfig());
  const { data: p, loading, error, reload } = useProperty(id);
  const stories = useBytesStories();
  const [img, setImg] = useState(0);
  const [lightbox, setLightbox] = useState(false);

  if (loading && !p) return <PageLoading label="Loading property" />;
  if (error || !p) return <PageError message={error ?? 'Property not found.'} onRetry={reload} />;

  const photos = propertyPhotos(p);
  const shown = photos.slice(0, 5);
  const cells = Math.max(shown.length, 1);
  const go = (path: string) => requireAuth(() => router.push(`/properties/${p._id}/${path}`));
  const area = propertyArea(p);
  const bhk = propertyBhk(p);
  const rate = pricePerSqft(p);
  const saved = favorites.has(p._id);
  const unit = unitNumber(p);
  const up = !!p.isUpcoming;
  const meta = typeByApi(p.type);
  const fullType = meta ? `${meta.label}${meta.sub ? ' ' + meta.sub : ''}` : typeLabel(p.type);
  const bytes = bytesFor(categoryIdOf(p), stories);
  const highlights = [
    { icon: 'home', label: 'Type', value: fullType },
    { icon: 'bed-double', label: 'Configuration', value: bhk > 0 ? `${bhk} BHK` : '—' },
    { icon: 'ruler', label: 'Built-up area', value: area ? `${area.toLocaleString('en-IN')} sqft` : '—' },
    { icon: 'building', label: 'Floor', value: floorLabel(p) },
    { icon: 'compass', label: 'Facing', value: p.specs?.facing || '—' },
    { icon: 'trending-up', label: 'Price per sqft', value: rate ? formatINR(rate) : '—' },
  ];
  const specs = specRows(p);
  const sections: Array<[string, string]> = [['overview', 'Overview'], ...(bytes ? [['why', bytes.why] as [string, string]] : []), ['facts', 'Facts & features'], ['amenities', 'Amenities'], ['floor', 'Floor plans'], ['location', 'Location'], ['similar', 'Similar homes']];
  const goSec = (sec: string) => {
    const el = document.getElementById('sec-' + sec);
    const sc = document.getElementById('wa-main');
    if (el && sc) sc.scrollTo({ top: el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 64, behavior: 'smooth' });
  };
  const openAt = (i: number) => { if (!photos.length) return; setImg(i); setLightbox(true); };
  const share = () => requireAuth(() => { shareLink(p.title).then((r) => { if (r === 'copied') toast('Share link copied', 'link'); }).catch(() => toastError('Could not share this link.')); });
  const advisor = p.assignedAdvisor;
  const advisorRatingLabel = advisorRating(advisor);
  const callAdvisor = () => requireAuth(() => {
    const tel = advisorTel(advisor) ?? contact.telUrl;
    if (tel) window.location.href = tel; else router.push('/support/call');
  });
  const offer = activeOffer(p);
  const dealPrice = offerPrice(p);
  const address = [p.title + (unit ? ` · Flat ${unit}` : ''), propertyLocation(p)].filter(Boolean).join(', ');

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 lg:px-8 py-5">
      <div className="flex items-center justify-between gap-4 mb-3">
        <button type="button" onClick={back} className="flex items-center gap-1.5 text-[14px] font-bold text-brand-700 hover:underline"><Icon name="chevron-left" size={18} />Back to search</button>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => toggleFavorite(p._id)} className="h-10 px-3 rounded-lg flex items-center gap-1.5 text-[14px] font-bold text-ink-900 hover:bg-ink-100 transition"><Icon name="heart" size={18} color={saved ? '#E11D48' : '#0F172A'} style={{ fill: saved ? '#E11D48' : 'transparent' }} />{saved ? 'Saved' : 'Save'}</button>
          <button type="button" onClick={share} className="h-10 px-3 rounded-lg flex items-center gap-1.5 text-[14px] font-bold text-ink-900 hover:bg-ink-100 transition"><Icon name="share-2" size={18} />Share</button>
        </div>
      </div>

      {/* photo collage */}
      <div className="relative grid grid-cols-4 grid-rows-2 gap-1.5 rounded-xl overflow-hidden" style={{ height: 460 }}>
        {Array.from({ length: cells }, (_, i) => (
          <button type="button" key={i} onClick={() => openAt(i)} aria-label={shown.length ? `Open photo ${i + 1} of ${photos.length}` : 'No photos yet'} className={cx('relative overflow-hidden', shown.length ? 'cursor-zoom-in' : 'cursor-default', cellClass(cells, i))}>
            <PhotoPlaceholder tag={p._id + i} src={shown[i]} style={{ height: '100%' }} />
          </button>
        ))}
        <div className="absolute top-3 left-3 flex gap-1.5 pointer-events-none">
          {up ? <span className={zBadge}><Icon name="rocket" size={12} color="#B45309" />Upcoming launch</span> : isVerified(p) && <span className={zBadge}><Icon name="badge-check" size={12} color="#047857" />Legally verified</span>}
        </div>
        <div className="absolute bottom-3 left-3 flex gap-2">
          {([['scan', '360° tour', 'vr-tour'], ['plane', 'Aerial view', 'aerial']] as const).map(([ic, l, path]) => (
            <button type="button" key={l} onClick={() => go(path)} className="h-9 px-3 rounded-lg bg-white text-ink-900 text-[13px] font-bold shadow flex items-center gap-1.5 hover:bg-ink-100 transition"><Icon name={ic} size={15} color="#1259D4" />{l}</button>
          ))}
        </div>
        {photos.length > 0 && <button type="button" onClick={() => openAt(0)} className="absolute bottom-3 right-3 h-9 px-3 rounded-lg bg-white text-ink-900 text-[13px] font-bold shadow flex items-center gap-1.5 hover:bg-ink-100 transition"><Icon name="images" size={15} />See all {photos.length} photo{photos.length === 1 ? '' : 's'}</button>}
      </div>

      <div className="grid lg:grid-cols-[1fr_380px] gap-10 mt-6 items-start">
        {/* left column */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            <div className="text-[34px] font-extrabold text-ink-900 leading-none">{formatINR(p.price)}</div>
            <div className="flex items-end gap-5 text-ink-900">
              {bhk > 0 && <div><span className="text-[22px] font-extrabold">{bhk}</span> <span className="text-[14px]">beds</span></div>}
              {area > 0 && <div><span className="text-[22px] font-extrabold">{area.toLocaleString('en-IN')}</span> <span className="text-[14px]">sqft</span></div>}
            </div>
          </div>
          <h1 className="text-[15px] font-normal text-ink-900 mt-2">{address}</h1>
          {offer && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <Icon name="tag" size={17} color="#BE123C" />
              <span className="text-[14px] font-extrabold text-rose-800">{offer.label}</span>
              {dealPrice && <span className="text-[13.5px] text-ink-900">Now <b>{formatINR(dealPrice)}</b>, was <s>{formatINR(p.price)}</s></span>}
              <span className="text-[12.5px] text-ink-700">{offer.expiresAt ? `Valid till ${dayMonthYear(offer.expiresAt)} · ` : ''}T&amp;C apply</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-[14px]">
            <span className="flex items-center gap-1.5 font-bold text-ink-900"><span className={cx('w-2.5 h-2.5 rounded-full', up ? 'bg-amber-500' : 'bg-rose-600')}></span>{up ? 'Upcoming launch' : `${fullType} for sale`}</span>
            <span className="text-ink-700">Est. EMI: <b className="text-ink-900">₹ {emi(p.price).toLocaleString('en-IN')}/mo</b></span>
            <span className="text-ink-700">{p.isNegotiable ? 'Price negotiable' : 'Fixed price'}</span>
          </div>

          {/* section nav */}
          <div className="sticky top-0 z-10 bg-white border-b border-ink-200 mt-6 flex gap-1 overflow-x-auto hide-scroll">
            {sections.map(([k, l]) => <button type="button" key={k} onClick={() => goSec(k)} className="px-3 h-12 text-[14px] font-bold text-ink-700 hover:text-brand-700 border-b-2 border-transparent hover:border-brand-600 whitespace-nowrap transition">{l}</button>)}
          </div>

          <section id="sec-overview" className="pt-7">
            <h2 className={H2}>Overview</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {highlights.map((h) => (
                <div key={h.label} className="rounded-lg bg-ink-50 p-3.5 flex items-start gap-3">
                  <Icon name={h.icon} size={18} color="#1259D4" className="mt-0.5 shrink-0" />
                  <div className="min-w-0"><div className="text-[12px] text-ink-500">{h.label}</div><div className="text-[14px] font-bold text-ink-900 truncate">{h.value}</div></div>
                </div>
              ))}
            </div>
            <p className="text-[15px] text-ink-900 leading-relaxed mt-5 whitespace-pre-line">{p.description || 'The owner has not added a description yet.'}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-4 text-[13px] text-ink-700">
              {p.createdAt && <span>Posted {timeAgo(p.createdAt)}</span>}
              <span><b className="text-ink-900">{(p.metrics?.views ?? 0).toLocaleString('en-IN')}</b> views</span>
              <span><b className="text-ink-900">{p.metrics?.enquiries ?? 0}</b> enquiries</span>
              <span>Listed by <b className="text-ink-900">Builtglory</b></span>
            </div>
          </section>

          {bytes && (
            <section id="sec-why" className="pt-10">
              <h2 className={H2}>{bytes.why}</h2>
              <BytesPanel b={bytes} />
            </section>
          )}

          <section id="sec-facts" className="pt-10">
            <h2 className={H2}>Facts &amp; features</h2>
            {specs.length ? (
              <div className="grid sm:grid-cols-2 gap-x-10">
                {specs.slice(0, 8).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-3 border-b border-ink-200">
                    <span className="text-[14px] text-ink-700">{k}</span><span className="text-[14px] font-bold text-ink-900 text-right">{v}</span>
                  </div>
                ))}
              </div>
            ) : <p className={MUTED}>Specifications haven&apos;t been added for this listing yet.</p>}
            <button type="button" onClick={() => go('specs')} className="mt-4 text-[14px] font-bold text-brand-700 hover:underline flex items-center gap-1">See full specifications<Icon name="arrow-right" size={15} /></button>
          </section>

          <section id="sec-amenities" className="pt-10">
            <h2 className={H2}>Amenities</h2>
            {(p.amenities ?? []).length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3 gap-x-6">
                {(p.amenities ?? []).map((a) => <div key={a} className="flex items-center gap-2.5 text-[14px] text-ink-900"><Icon name={amenityIcon(a)} size={18} color="#1259D4" />{a}</div>)}
              </div>
            ) : <p className={MUTED}>No amenities listed for this property.</p>}
          </section>

          <section id="sec-floor" className="pt-10">
            <h2 className={H2}>Floor plans</h2>
            {p.media?.floorPlanUrl ? (
              <div className="grid sm:grid-cols-3 gap-4">
                <button type="button" onClick={() => go('floor-plan')} className="group rounded-lg overflow-hidden relative aspect-[4/3] bg-gradient-to-br from-emerald-400 to-emerald-500 grid place-items-center">
                  <CoverImg src={p.media.floorPlanUrl} className="!object-contain bg-white" />
                  <span className="absolute bottom-2.5 left-2.5 bg-black/45 text-white text-[12px] font-bold px-2 py-0.5 rounded">Plan 1</span>
                  <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/30 grid place-items-center"><Icon name="maximize-2" size={14} color="#fff" /></span>
                </button>
              </div>
            ) : <p className={MUTED}>A floor plan hasn&apos;t been uploaded for this property yet.</p>}
          </section>

          <section id="sec-location" className="pt-10">
            <h2 className={H2}>Location</h2>
            <div className="rounded-lg overflow-hidden border border-ink-200 relative">
              <AddressMap address={p.address} pinId={p._id} label="Home" height={320} />
              <div className="absolute bottom-4 left-4 right-4 z-[500] bg-white rounded-lg p-3 flex flex-wrap items-center gap-x-3 gap-y-1 shadow">
                <Icon name="map-pin" size={18} color="#1259D4" />
                <div className="text-[14px] font-bold text-ink-900 min-w-0 truncate">{propertyLocation(p) || 'Location on request'}</div>
                <a href={mapsUrl(p)} target="_blank" rel="noopener noreferrer" className="ml-auto text-[13.5px] text-brand-700 font-bold hover:underline whitespace-nowrap">Open in Google Maps ↗</a>
                <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className="text-[13.5px] text-brand-700 font-bold hover:underline whitespace-nowrap">Directions ↗</a>
              </div>
            </div>
          </section>

          <section id="sec-similar" className="pt-10 pb-4">
            <h2 className={H2}>Similar homes</h2>
            <SimilarHomes p={p} />
          </section>
        </div>

        {/* sticky contact column */}
        <div className="lg:sticky lg:top-4 space-y-4">
          <div className="bg-white rounded-xl border border-ink-200 shadow-[0_4px_18px_rgba(0,0,0,.1)] p-5">
            <div className="text-[16px] font-extrabold text-ink-900">Interested in this home?</div>
            <p className="text-[13px] text-ink-700 mt-1">Your Builtglory advisor replies within an hour.</p>
            <div className="mt-4 space-y-2.5">
              <Button size="lg" className="w-full" onClick={() => go('enquiry')}>Submit enquiry</Button>
              <Button variant="outline" size="lg" className="w-full" icon="video" onClick={() => go('nri-call')}>NRI video tour</Button>
              <Button variant="outline" className="w-full" icon="git-compare" onClick={() => go('compare')}>Compare</Button>
            </div>
            <div className="flex items-center gap-3 mt-5 pt-4 border-t border-ink-200">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 grid place-items-center text-white text-[13px] font-bold shrink-0">{advisorInitials(advisor)}</div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold text-ink-900 truncate">{advisorName(advisor) ?? 'Builtglory Advisor'}</div>
                <div className="text-[12px] text-ink-700">{advisorName(advisor) ? ['Your Builtglory advisor', advisorRatingLabel].filter(Boolean).join(' · ') : 'Assigned after your enquiry'}</div>
              </div>
              <button type="button" onClick={callAdvisor} aria-label={advisorName(advisor) ? `Call ${advisorName(advisor)}` : 'Call Builtglory'} className="w-10 h-10 rounded-full border border-ink-300 grid place-items-center shrink-0 hover:bg-ink-100 transition"><Icon name="phone" size={17} color="#1259D4" /></button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-ink-200 p-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-brand-50 grid place-items-center shrink-0"><Icon name="globe" size={20} color="#1259D4" /></div>
              <div className="min-w-0"><div className="text-[14px] font-bold text-ink-900">Buying from abroad?</div><p className="text-[12.5px] text-ink-700 mt-0.5">Enquire as an NRI and choose Buy only, or Buy + Builtglory Maintenance (charges apply).</p></div>
            </div>
            <Button variant="outline" size="sm" className="w-full mt-3.5" icon="globe" onClick={() => go('enquiry?nri=1')}>Enquire as NRI</Button>
          </div>

          <div className="bg-emerald-50 rounded-xl border border-emerald-100 p-4 flex gap-3">
            <Icon name="shield-check" size={22} color="#059669" className="shrink-0" />
            <div><div className="text-[13px] font-bold text-emerald-800">Builtglory Assured</div><p className="text-[12px] text-emerald-700 mt-0.5">Title, legal &amp; encumbrance verified. Payments protected by escrow.</p></div>
          </div>
        </div>
      </div>

      {lightbox && <Lightbox p={p} photos={photos} img={img} setImg={setImg} onClose={() => setLightbox(false)} />}
    </div>
  );
}
