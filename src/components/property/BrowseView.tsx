'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Pill } from '../ui/Tag';
import { Button } from '../ui/Button';
import { PageWrap } from '../ui/PageWrap';
import { BytesPanel, CatTile, PropCard } from '../ui/PropCard';
import { PhotoPlaceholder } from '../ui/Photo';
import { Loading, ErrorState } from '../ui/StateViews';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useBytesStories } from '../../hooks/useContent';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { listProperties } from '../../services/propertyService';
import { recordSearch } from '../../services/searchService';
import { requestSeniorCallback } from '../../services/supportService';
import { errorMessage } from '../../services/api';
import { LiveMap, type LiveMapPin } from '../ui/LiveMap';
import { forwardGeocode } from '../../services/geoService';
import { PROPERTY_TYPES, SENIOR_BUY, bytesFor, cityCenter, typeById } from '../../lib/catalog';
import { cx, formatINR } from '../../lib/format';
import { isSeniorFriendly, mapsUrl, propertyArea, propertyCity, propertyLocation, propertyPhotos, seniorAccessNote } from '../../lib/property';
import { setNriMode } from '../../lib/nriMode';
import { useCatalogRefresh } from '../../lib/realtime';
import type { PropertyListQuery } from '../../types/property';

type Sort = 'relevance' | 'low' | 'high' | 'area';
type PopId = 'price' | 'beds' | 'type' | 'more';
const BUDGET_MAX = 1000; // lakh → ₹10 Cr; the top of the slider means "no limit"
const AMENITY_FILTERS = ['Lift', 'Gym', 'Pool', 'Parking', 'Security', 'Power Backup'];
const SHOWN_TYPES = PROPERTY_TYPES.filter((t) => t.id !== 'nri' && t.id !== 'senior');
const typeName = (id: string) => { const t = typeById(id); return t ? `${t.label}${t.sub ? ' ' + t.sub : ''}` : id; };

function Check({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center gap-2.5 py-1.5 group">
      <span className={cx('rounded-[5px] border grid place-items-center shrink-0 transition', on ? 'bg-brand-600 border-brand-600' : 'border-ink-400 group-hover:border-ink-900')} style={{ width: 18, height: 18 }}>
        {on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</span>
      <span className="text-[14px] text-ink-900 flex-1 text-left">{label}</span>
    </button>
  );
}

function Popover({ id, label, active, open, setOpen, width = 300, children }: { id: PopId; label: string; active: boolean; open: PopId | null; setOpen: (v: PopId | null) => void; width?: number; children: ReactNode }) {
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id} className={cx('h-10 px-3.5 rounded-lg border text-[14px] font-bold flex items-center gap-1.5 transition whitespace-nowrap', active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-ink-400 text-ink-900 hover:border-ink-900')}>
        {label}<Icon name={open === id ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
      {open === id && <div className="absolute left-0 top-12 z-50 bg-white rounded-lg shadow-[0_10px_34px_rgba(0,0,0,.22)] border border-ink-200 p-4 fade-in max-w-[calc(100vw-2rem)]" style={{ width }}>{children}</div>}
    </div>
  );
}

interface BrowseProps { initialType?: string; initialSearch?: string; initialNri?: boolean; showAll?: boolean }

/** Buy: category picker, then filter bar + live map beside the results list (GET /properties). */
export function BrowseView({ initialType, initialSearch, initialNri, showAll }: BrowseProps) {
  const router = useRouter();
  const stories = useBytesStories();
  const { requireAuth } = useSession();
  const { toast, toastError } = useToast();
  const validType = initialType && typeById(initialType) && initialType !== 'nri' ? initialType : null;
  const [calling, setCalling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [types, setTypes] = useState<Set<string>>(new Set(validType ? [validType] : []));
  const [bhks, setBhks] = useState<Set<string>>(new Set());
  const [amens, setAmens] = useState<Set<string>>(new Set());
  const [budget, setBudget] = useState(BUDGET_MAX);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('relevance');
  const [q, setQ] = useState(initialSearch?.trim() || '');
  const [term, setTerm] = useState(initialSearch?.trim() || '');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [open, setOpen] = useState<PopId | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [pinSel, setPinSel] = useState<string | null>(null);
  const [nri, setNri] = useState(!!initialNri);
  const [picked, setPicked] = useState(Boolean(validType || initialSearch || initialNri || showAll));
  const [lookedUp, setLookedUp] = useState<Record<string, { latitude: number; longitude: number }>>({});

  // Arriving from NRI Services keeps the mode for the enquiry form.
  useEffect(() => { if (initialNri) setNriMode(true); }, [initialNri]);

  // Typing filters the list once the user pauses.
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const toggleSet = (setter: (fn: (s: Set<string>) => Set<string>) => void) => (v: string) => setter((s) => { const n = new Set(s); if (n.has(v)) n.delete(v); else n.add(v); return n; });

  // Senior Citizen is a browse mode, not an API type: senior-friendly homes are derived from listing data.
  const seniorMode = types.has('senior');
  const kindTypes = [...types].filter((t) => t !== 'senior');
  const base: PropertyListQuery = {
    maxPrice: budget < BUDGET_MAX ? budget * 100000 : undefined,
    bhk: bhks.size ? [...bhks].map((b) => (b === '5' ? '5+' : b)).join(',') : undefined,
    amenities: amens.size ? [...amens].join(',') : undefined,
    verified: verifiedOnly || undefined,
    upcoming: false,
    search: term || undefined,
    sort: sort === 'low' ? 'price_asc' : sort === 'high' ? 'price_desc' : 'relevance',
    limit: seniorMode ? 100 : 50,
  };
  const typeList = kindTypes.map((t) => typeById(t)?.api).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const query = useApiQuery(async (signal) => {
    // The API filters one property type per request; several ticked types are fetched in parallel and merged.
    if (typeList.length <= 1) return listProperties({ ...base, type: typeList[0] }, signal);
    const parts = await Promise.all(typeList.map((type) => listProperties({ ...base, type }, signal)));
    return { items: parts.flatMap((p) => p.items), meta: { total: parts.reduce((a, p) => a + (p.meta.total ?? 0), 0) } };
  }, [JSON.stringify(base), typeList.join(',')], picked);

  useCatalogRefresh(query.reload);

  let list = query.data?.items ?? [];
  if (seniorMode) list = list.filter(isSeniorFriendly);
  if (typeList.length > 1 && sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
  if (typeList.length > 1 && sort === 'high') list = [...list].sort((a, b) => b.price - a.price);
  if (sort === 'area') list = [...list].sort((a, b) => propertyArea(b) - propertyArea(a));
  const count = seniorMode ? list.length : query.data?.meta.total ?? list.length;
  const cities = [...new Set(list.map(propertyCity).filter(Boolean))];
  const city = cities.length === 1 ? cities[0]! : '';

  const missingKey = list.filter((p) => typeof p.address?.latitude !== 'number').map((p) => p._id).join(',');
  useEffect(() => {
    const missing = list.filter((p) => typeof p.address?.latitude !== 'number' && (p.address?.locality || p.address?.city || p.address?.line1));
    if (!missing.length) return undefined;
    let cancelled = false;
    void (async () => {
      for (const p of missing) {
        if (cancelled) return;
        const place = [p.address?.line1, p.address?.locality, p.address?.city, p.address?.state, p.address?.pincode, 'India'].filter(Boolean).join(', ');
        try {
          const hit = await forwardGeocode(place);
          if (!cancelled && hit) setLookedUp((current) => ({ ...current, [p._id]: { latitude: hit.latitude, longitude: hit.longitude } }));
        } catch { /* the next listing can still be placed */ }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the set of listings without coordinates changes
  }, [missingKey]);

  const clearAll = () => { setTypes(new Set()); setBhks(new Set()); setAmens(new Set()); setBudget(BUDGET_MAX); setVerifiedOnly(false); setQ(''); setTerm(''); };
  const moreCount = amens.size + (verifiedOnly ? 1 : 0) + (seniorMode ? 1 : 0);
  const activeCount = kindTypes.length + bhks.size + moreCount + (budget < BUDGET_MAX ? 1 : 0) + (term ? 1 : 0);

  const enterNri = (on: boolean) => {
    setNri(on);
    setNriMode(on);
    // Keep the address bar in step so the NRI Services tab highlights (Next syncs native history updates).
    window.history.replaceState(null, '', on ? '/browse?nri=1' : '/browse?all=1');
  };

  const seniorCallBack = () => requireAuth(() => {
    if (calling) return;
    setCalling(true);
    requestSeniorCallback('buy')
      .then(() => toast('Your advisor will call you within 30 minutes', 'phone'))
      .catch((e: unknown) => toastError(errorMessage(e, 'Could not request a call back.')))
      .finally(() => setCalling(false));
  });

  // POST /me/searches keeps the term in the signed-in user's recent searches.
  const saveSearch = () => requireAuth(() => {
    const saved = q.trim() || (kindTypes.length ? kindTypes.map(typeName).join(', ') : seniorMode ? 'Senior-friendly homes' : '');
    if (!saved) { toast('Type a locality or project to save this search', 'search'); return; }
    if (saving) return;
    setSaving(true);
    recordSearch(saved)
      .then(() => toast(`Saved “${saved}” to your recent searches`, 'check-circle'))
      .catch((e: unknown) => toastError(errorMessage(e, 'Could not save this search.')))
      .finally(() => setSaving(false));
  });

  if (!picked) return (
    <PageWrap className="!max-w-[880px]">
      <h1 className="text-[26px] font-extrabold tracking-tight text-ink-900">What are you looking to buy?</h1>
      <p className="text-[14px] text-ink-700 mt-1.5">Select a property type to get started, or <button type="button" onClick={() => setPicked(true)} className="font-bold text-brand-700 hover:underline">see all homes</button>.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-6">
        {PROPERTY_TYPES.map((t) => <CatTile key={t.id} t={t} active={t.id === 'nri' && nri} onClick={() => { if (t.id === 'organic') { router.push('/organic?sub=homes'); return; } if (t.id === 'nri') { enterNri(true); setPicked(true); return; } setTypes(new Set([t.id])); setPicked(true); }} />)}
      </div>
    </PageWrap>
  );

  const pins: LiveMapPin[] = list.flatMap((p) => {
    const latitude = typeof p.address?.latitude === 'number' ? p.address.latitude : lookedUp[p._id]?.latitude;
    const longitude = typeof p.address?.longitude === 'number' ? p.address.longitude : lookedUp[p._id]?.longitude;
    return typeof latitude === 'number' && typeof longitude === 'number' ? [{ id: p._id, latitude, longitude, label: formatINR(p.price).replace('₹ ', '₹') }] : [];
  });
  const selected = pinSel ? list.find((p) => p._id === pinSel) ?? null : null;
  const bytes = kindTypes.length === 1 ? bytesFor(kindTypes[0], stories) : null;
  const title = seniorMode ? 'Senior-friendly homes' : kindTypes.length === 1 ? `${typeName(kindTypes[0]!)} for sale` : 'Real estate & homes for sale';
  const cityLabel = city || 'India';

  return (
    <div className="flex flex-col h-full">
      {open && <div className="fixed inset-0 z-30" onClick={() => setOpen(null)}></div>}
      {/* filter bar */}
      <div className="shrink-0 bg-white border-b border-ink-200 px-4 lg:px-6 py-3 flex items-center gap-2 flex-wrap relative z-40">
        <div className="flex items-center gap-2 h-10 pl-3.5 pr-2 rounded-lg border border-ink-400 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100 w-full sm:w-[300px]">
          <label htmlFor="bw-q" className="sr-only">Locality or project</label>
          <input id="bw-q" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setTerm(q.trim()); }} placeholder="Locality or project" className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-ink-900 placeholder:text-ink-500" />
          {q ? <button type="button" onClick={() => { setQ(''); setTerm(''); }} aria-label="Clear search" className="w-7 h-7 grid place-items-center rounded hover:bg-ink-100"><Icon name="x" size={15} color="#334155" /></button> : <Icon name="search" size={17} color="#334155" />}
        </div>
        <span className="h-10 px-3.5 rounded-lg border border-ink-400 text-[14px] font-bold text-ink-900 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-600"></span>For sale</span>
        <Popover id="price" label={budget < BUDGET_MAX ? `Up to ${formatINR(budget * 100000)}` : 'Price'} active={budget < BUDGET_MAX} open={open} setOpen={setOpen}>
          <div className="text-[13px] font-bold text-ink-900 mb-3">Maximum price · {budget < BUDGET_MAX ? formatINR(budget * 100000) : 'Any'}</div>
          <input type="range" min="10" max={BUDGET_MAX} step="10" value={budget} onChange={(e) => setBudget(+e.target.value)} aria-label="Maximum price" className="w-full accent-brand-600" />
          <div className="flex justify-between text-[12px] text-ink-500 mt-1"><span>₹10 L</span><span>₹10 Cr+</span></div>
        </Popover>
        <Popover id="beds" label={bhks.size ? `${[...bhks].sort().map((b) => (b === '5' ? '5+' : b)).join(', ')} BHK` : 'Beds'} active={bhks.size > 0} open={open} setOpen={setOpen} width={280}>
          <div className="text-[13px] font-bold text-ink-900 mb-3">Bedrooms</div>
          <div className="flex gap-2 flex-wrap">{['1', '2', '3', '4', '5'].map((b) => <Pill key={b} active={bhks.has(b)} onClick={() => toggleSet(setBhks)(b)}>{b === '5' ? '5+' : b} BHK</Pill>)}</div>
        </Popover>
        <Popover id="type" label={kindTypes.length ? `Home type (${kindTypes.length})` : 'Home type'} active={kindTypes.length > 0} open={open} setOpen={setOpen} width={400}>
          <div className="grid grid-cols-2 gap-x-4">{SHOWN_TYPES.map((t) => <Check key={t.id} on={types.has(t.id)} onClick={() => toggleSet(setTypes)(t.id)} label={typeName(t.id)} />)}</div>
        </Popover>
        <Popover id="more" label={moreCount ? `More (${moreCount})` : 'More'} active={moreCount > 0} open={open} setOpen={setOpen}>
          <div className="text-[13px] font-bold text-ink-900 mb-1">Amenities</div>
          {AMENITY_FILTERS.map((a) => <Check key={a} on={amens.has(a)} onClick={() => toggleSet(setAmens)(a)} label={a} />)}
          <div className="text-[13px] font-bold text-ink-900 mt-3 mb-1">Trust &amp; access</div>
          <Check on={verifiedOnly} onClick={() => setVerifiedOnly((v) => !v)} label="Verified listings only" />
          <Check on={seniorMode} onClick={() => toggleSet(setTypes)('senior')} label="Senior-friendly homes" />
        </Popover>
        <Button size="sm" className="!h-10" loading={saving} onClick={saveSearch}>Save search</Button>
        {activeCount > 0 && <button type="button" onClick={clearAll} className="h-10 px-2 text-[14px] font-bold text-brand-700 hover:underline">Clear filters</button>}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setPicked(false)} className="hidden sm:flex h-10 px-3 rounded-lg text-[14px] font-bold text-ink-900 hover:bg-ink-100 items-center gap-1.5"><Icon name="layout-grid" size={16} />Categories</button>
          <button type="button" onClick={() => setView((v) => (v === 'map' ? 'list' : 'map'))} className="lg:hidden h-10 px-3.5 rounded-lg border border-ink-400 text-[14px] font-bold text-ink-900 flex items-center gap-1.5"><Icon name={view === 'map' ? 'layout-grid' : 'map'} size={16} />{view === 'map' ? 'List' : 'Map'}</button>
        </div>
      </div>

      {/* map + list */}
      <div className="flex-1 min-h-0 flex">
        <div className={cx('relative flex-1 min-w-0 overflow-hidden bg-[#e8eef4]', view === 'map' ? 'block' : 'hidden lg:block')}>
          <LiveMap height="100%" className="absolute inset-0" pins={pins} activeId={hover ?? pinSel} center={city ? cityCenter(city) : null} onPinClick={(id) => setPinSel((cur) => (cur === id ? null : id))} />
          {selected && (
            <div className="absolute top-4 left-4 z-[500] w-60 bg-white rounded-lg shadow-[0_10px_28px_rgba(0,0,0,.25)] overflow-hidden fade-in">
              <PhotoPlaceholder tag={selected._id} src={propertyPhotos(selected)[0]} height={96} />
              <button type="button" onClick={() => setPinSel(null)} aria-label="Close" className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white/95 grid place-items-center shadow-sm"><Icon name="x" size={14} color="#0F172A" /></button>
              <div className="p-3">
                <div className="text-[16px] font-extrabold text-ink-900">{formatINR(selected.price)}</div>
                <div className="text-[12.5px] text-ink-700 truncate">{selected.title}</div>
                <div className="text-[12px] text-ink-500 truncate">{propertyLocation(selected)}</div>
                <div className="grid grid-cols-2 gap-2 mt-2.5">
                  <button type="button" onClick={() => router.push(`/properties/${selected._id}`)} className="h-9 rounded-lg bg-brand-600 text-white text-[12.5px] font-bold hover:bg-brand-700">View home</button>
                  <a href={mapsUrl(selected)} target="_blank" rel="noopener noreferrer" className="h-9 rounded-lg border border-brand-600 text-brand-700 text-[12.5px] font-bold grid place-items-center hover:bg-brand-50">Google Maps ↗</a>
                </div>
              </div>
            </div>
          )}
          <div className="absolute bottom-4 left-4 z-[500] flex flex-wrap items-center gap-2 pr-4">
            <div className="bg-white rounded-lg shadow px-3 py-2 text-[12.5px] font-bold text-ink-900">{pins.length} {pins.length === 1 ? 'home' : 'homes'} on map{pins.length < list.length ? ` · ${list.length - pins.length} without a location` : ''}</div>
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cityLabel)}`} target="_blank" rel="noopener noreferrer" className="bg-white rounded-lg shadow px-3 py-2 text-[12.5px] font-bold text-brand-700 hover:bg-ink-50">Open {cityLabel} in Google Maps ↗</a>
          </div>
        </div>

        <div className={cx('w-full lg:w-[660px] xl:w-[740px] shrink-0 overflow-y-auto bg-white', view === 'map' ? 'hidden lg:block' : 'block')}>
          <div className="p-4 lg:p-5">
            <h1 className="text-[20px] font-extrabold tracking-tight text-ink-900">{title}</h1>
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="text-[13.5px] text-ink-700"><b className="text-ink-900">{query.loading && !query.data ? '…' : count}</b> {count === 1 ? 'result' : 'results'}{city ? ` in ${city}` : ''}{term ? ` for “${term}”` : ''}</span>
              <label className="flex items-center gap-1.5 text-[13.5px] font-bold text-brand-700">Sort:
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="bg-transparent outline-none font-bold text-brand-700 cursor-pointer">
                  <option value="relevance">Relevance</option><option value="low">Price (low to high)</option><option value="high">Price (high to low)</option><option value="area">Largest area</option>
                </select>
              </label>
            </div>

            {bytes && <div className="mt-4"><BytesPanel b={bytes} compact /></div>}

            {nri && (
              <div className="mt-4 rounded-lg border border-brand-100 bg-brand-50/60 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-white grid place-items-center shrink-0"><Icon name="globe" size={19} color="#1259D4" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3"><div className="text-[14.5px] font-bold text-ink-900">Buying from abroad (NRI)</div><button type="button" onClick={() => enterNri(false)} className="text-[12.5px] font-bold text-brand-700 hover:underline shrink-0">Not an NRI?</button></div>
                    <div className="text-[12.5px] text-ink-700 mt-0.5">Browse and buy any home like every buyer. When you enquire, choose how it will be managed:</div>
                    <div className="grid sm:grid-cols-2 gap-2 mt-2.5">
                      {[['key-round', 'Buy only', 'Manage it yourself or through family'], ['wrench', 'Buy + Builtglory Maintenance', 'Hand over the keys; charges apply']].map(([ic, t, d]) => (
                        <div key={t} className="flex items-start gap-2 rounded-lg bg-white border border-brand-100 p-2.5"><Icon name={ic!} size={15} color="#1259D4" className="mt-0.5 shrink-0" /><div><div className="text-[12.5px] font-bold text-ink-900">{t}</div><div className="text-[11.5px] text-ink-600">{d}</div></div></div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {seniorMode && (
              <div className="mt-4 rounded-lg border border-violet-100 bg-violet-50/60 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-white grid place-items-center shrink-0"><Icon name="heart-handshake" size={19} color="#7C3AED" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[14.5px] font-bold text-ink-900">Senior Citizen assisted buying</div>
                    <div className="text-[12.5px] text-ink-700 mt-0.5">Homes checked for easy access, plus an advisor who handles the visits and paperwork with you.</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2">{SENIOR_BUY.map(([ic, t]) => <span key={t} className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink-700"><Icon name={ic} size={14} color="#7C3AED" />{t}</span>)}</div>
                    <Button variant="outline" size="sm" icon="phone" className="mt-3" loading={calling} onClick={seniorCallBack}>Request a call back</Button>
                  </div>
                </div>
              </div>
            )}

            {query.loading && !query.data ? <div className="mt-4"><Loading label="Loading properties" /></div>
              : query.error ? <div className="mt-4"><ErrorState message={query.error} onRetry={query.reload} /></div>
              : (
                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  {list.map((p) => <PropCard key={p._id} p={p} note={seniorMode ? seniorAccessNote(p) : null} onHover={setHover} hovered={hover === p._id} />)}
                </div>
              )}
            {!query.loading && !query.error && list.length === 0 && (
              <div className="text-center py-16 mt-4 rounded-lg border border-dashed border-ink-300">
                <div className="w-14 h-14 rounded-full bg-ink-100 grid place-items-center mx-auto"><Icon name="search-x" size={26} color="#64748B" /></div>
                <div className="text-[15px] font-bold text-ink-900 mt-4">No homes match your search</div>
                <p className="text-[13px] text-ink-700 mt-1">Try a wider budget or fewer filters.</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={clearAll}>Clear filters</Button>
              </div>
            )}
            <p className="text-[11.5px] text-ink-500 mt-6">Every listing is checked by Builtglory for title, legal and site details before it goes live.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
