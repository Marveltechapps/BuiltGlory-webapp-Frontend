'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Tag } from '../ui/Tag';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { PageWrap, BackLink } from '../ui/PageWrap';
import { PhotoPlaceholder } from '../ui/Photo';
import { FieldRow, FormError, TextInput } from '../ui/FormFields';
import { Loading } from '../ui/StateViews';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useBack } from '../../hooks/useNavigation';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { getProperty, listProperties } from '../../services/propertyService';
import { requestNriMaintenance } from '../../services/supportService';
import { errorMessage } from '../../services/api';
import { NRI_COUNTRIES, NRI_SERVICES } from '../../lib/catalog';
import { cx, formatINR } from '../../lib/format';
import { propertyLocality, propertyLocation, propertyPhotos } from '../../lib/property';
import type { Property } from '../../types/property';

const STEPS: Array<[string, string, string]> = [
  ['search', 'Buy a verified home', 'Pick a property, tour it on video and sign online.'],
  ['key-round', 'Hand over the keys', 'Our team takes the keys and records the condition of every room.'],
  ['wrench', 'We maintain it', 'Cleaning, repairs, bills and tenants, handled by Builtglory.'],
  ['file-text', 'Monthly report', 'Photos, expenses and updates in your app every month.'],
];
const NEXT: Array<[string, string]> = [
  ['Relationship manager call', 'Within 24 hours · quote shared'],
  ['Buy & register the property', 'Video tours, e-sign and escrow'],
  ['Key handover & condition report', 'Photos and video of every room'],
  ['Maintenance starts', 'Monthly report in your app'],
];
const DEFAULT_SERVICES = NRI_SERVICES.map((s) => s[1]).filter((s) => s !== 'Tenant search & rent collection');

function Opt({ on, onClick, children, className = '' }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx('rounded-2xl border text-left transition', on ? 'border-brand-600 bg-brand-50/60 ring-2 ring-brand-100' : 'border-ink-200 bg-white hover:border-brand-300', className)}>{children}</button>
  );
}

/** Buy › NRI Services: buy a verified home from abroad and hand it to Builtglory to maintain (request → RM callback with a quote). */
export function NriMaintenance({ propertyId }: { propertyId?: string }) {
  const router = useRouter();
  const back = useBack('/browse');
  const { user, requireAuth } = useSession();
  const { toast } = useToast();
  const homes = useApiQuery(async (signal) => {
    const [list, picked] = await Promise.all([
      listProperties({ limit: 12 }, signal),
      propertyId ? getProperty(propertyId, signal).catch(() => null) : Promise.resolve(null),
    ]);
    return picked && !list.items.some((x) => x._id === picked._id) ? [picked, ...list.items] : list.items;
  }, [propertyId ?? '']);
  const [pid, setPid] = useState<string | null>(propertyId ?? null);
  const [svc, setSvc] = useState<Set<string>>(new Set(DEFAULT_SERVICES));
  const [name, setName] = useState(user?.name ?? '');
  const [country, setCountry] = useState('UAE');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<{ p: Property | null; count: number } | null>(null);

  const list = homes.data ?? [];
  const p = list.find((x) => x._id === pid) ?? list[0] ?? null;
  const code = (NRI_COUNTRIES.find((c) => c[0] === country) ?? NRI_COUNTRIES[0]!)[1];
  const toggleSvc = (t: string) => setSvc((s0) => { const s = new Set(s0); if (s.has(t)) s.delete(t); else s.add(t); return s; });
  const ready = agree && svc.size > 0 && name.trim().length > 0 && phone.trim().length > 0;

  const submit = () => requireAuth(() => {
    if (!ready || busy) return;
    setBusy(true);
    setFormError(null);
    requestNriMaintenance({
      propertyId: p?._id, propertyTitle: p?.title,
      services: NRI_SERVICES.map((s) => s[1]).filter((s) => svc.has(s)),
      name: name.trim(), country, mobile: `${code} ${phone.trim()}`.trim(), email: email.trim() || undefined,
    }).then(() => {
      setDone({ p, count: svc.size });
      toast('Maintenance request submitted');
      document.getElementById('wa-main')?.scrollTo(0, 0);
    }).catch((e: unknown) => setFormError(errorMessage(e, 'Could not submit your request. Please try again.')))
      .finally(() => setBusy(false));
  });

  if (done) return (
    <PageWrap className="!max-w-[560px]">
      <Card className="p-8 text-center mt-6">
        <div className="w-24 h-24 rounded-full bg-emerald-50 grid place-items-center mx-auto ring-8 ring-emerald-50/60"><Icon name="circle-check" size={40} color="#059669" /></div>
        <h1 className="text-[24px] font-extrabold tracking-tight text-ink-900 mt-6 leading-tight">Maintenance request submitted</h1>
        <p className="text-[14px] text-ink-500 mt-2.5 max-w-sm mx-auto">Your NRI relationship manager will call you within 24 hours and share the quote for maintenance charges.</p>
        <div className="rounded-2xl bg-ink-50 p-5 mt-7 text-left space-y-2.5">
          {[['Property', done.p?.title ?? 'To be chosen with your RM'], ['Services', `${done.count} selected`], ['Charges', 'Quote shared before handover']].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 text-[13.5px]"><span className="text-ink-500">{k}</span><span className="font-bold text-ink-900 text-right">{v}</span></div>
          ))}
        </div>
        <div className="rounded-2xl border border-ink-200 p-5 mt-4 text-left">
          <div className="text-[12px] font-semibold text-ink-500 uppercase tracking-wide mb-3">What happens next</div>
          <div className="space-y-4">
            {NEXT.map(([t, s1], i) => (
              <div key={t} className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-brand-50 text-brand-600 grid place-items-center text-[12.5px] font-bold shrink-0">{i + 1}</span>
                <div><div className="text-[14px] font-bold text-ink-900">{t}</div><div className="text-[12px] text-ink-500">{s1}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Button variant="outline" onClick={() => router.push(done.p ? `/properties/${done.p._id}` : '/browse')}>{done.p ? 'View Property' : 'Browse'}</Button>
          <Button onClick={() => router.push('/')}>Home</Button>
        </div>
      </Card>
    </PageWrap>
  );

  return (
    <PageWrap className="!max-w-[1200px]">
      <BackLink onClick={back} className="mb-4">Buy</BackLink>

      <div className="rounded-3xl overflow-hidden relative" style={{ background: 'linear-gradient(120deg,#0A3270,#1259D4 60%,#1A6FFF)' }}>
        <div className="absolute inset-0 bg-grid opacity-30"></div>
        <div className="relative p-8 lg:p-10">
          <Tag tone="brand" icon="globe">NRI Services</Tag>
          <h1 className="text-white text-[30px] font-extrabold tracking-tight mt-3 max-w-2xl leading-tight">Buy in India. We&apos;ll look after it.</h1>
          <p className="text-white/80 text-[14.5px] mt-2 max-w-xl">Buy a verified Builtglory home from abroad and hand it over to us. We maintain the property, pay the bills and send you a monthly report. Maintenance charges apply.</p>
          <div className="flex flex-wrap gap-2 mt-5">
            {['Verified homes only', 'Video tours & e-sign', 'Monthly photo reports', 'Pay from NRE / NRO account'].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/15 text-white text-[12.5px] font-semibold"><Icon name="check" size={13} color="#fff" strokeWidth={3} />{t}</span>
            ))}
          </div>
        </div>
      </div>

      <h2 className="text-[18px] font-extrabold tracking-tight text-ink-900 mt-8 mb-4">How it works</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {STEPS.map(([ic, t, d], i) => (
          <Card key={t} className="p-5">
            <div className="flex items-center justify-between"><div className="w-11 h-11 rounded-xl bg-brand-50 grid place-items-center"><Icon name={ic} size={20} color="#1A6FFF" /></div><span className="text-[12px] font-bold text-ink-500">Step {i + 1}</span></div>
            <div className="text-[14.5px] font-bold text-ink-900 mt-3">{t}</div>
            <p className="text-[12.5px] text-ink-500 mt-1 leading-snug">{d}</p>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_360px] gap-8 mt-8 items-start">
        <div className="min-w-0 space-y-8">
          {/* services */}
          <div>
            <h2 className="text-[18px] font-extrabold tracking-tight text-ink-900">Services you need</h2>
            <p className="text-[13px] text-ink-500 mt-1 mb-4">Select everything Builtglory should take care of. You can change this later.</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {NRI_SERVICES.map(([ic, t]) => { const on = svc.has(t); return (
                <Opt key={t} on={on} onClick={() => toggleSvc(t)} className="p-3.5 flex items-center gap-3">
                  <div className={cx('w-10 h-10 rounded-xl grid place-items-center shrink-0', on ? 'bg-white' : 'bg-brand-50')}><Icon name={ic} size={18} color="#1A6FFF" /></div>
                  <span className="flex-1 text-[13.5px] font-semibold text-ink-800">{t}</span>
                  <span className={cx('w-5 h-5 rounded-md grid place-items-center shrink-0', on ? 'bg-brand-600' : 'border-2 border-ink-300')}>{on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</span>
                </Opt>
              ); })}
            </div>
            <div className="mt-4 p-3 rounded-xl bg-ink-50 flex items-start gap-2 text-[12.5px] text-ink-600"><Icon name="info" size={14} color="#64748B" className="mt-0.5 shrink-0" />Maintenance charges apply, based on property size and the services you select. Repair materials are billed at actual cost, only after your approval.</div>
          </div>

          {/* property */}
          <div>
            <div className="flex items-end justify-between gap-4 mb-4">
              <div><h2 className="text-[18px] font-extrabold tracking-tight text-ink-900">Property you&apos;re buying</h2><p className="text-[13px] text-ink-500 mt-1">Pick the home Builtglory will maintain after purchase.</p></div>
              <Button variant="ghost" size="sm" iconRight="arrow-right" onClick={() => router.push('/browse')}>Browse all</Button>
            </div>
            {homes.loading && !homes.data ? <Loading label="Loading properties" />
              : list.length === 0 ? <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-5 text-[13px] text-ink-500">{homes.error ?? 'No properties to pick from right now. Your relationship manager will help you choose one.'}</div>
              : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {list.map((x) => { const on = p?._id === x._id; return (
                    <Opt key={x._id} on={on} onClick={() => setPid(x._id)} className="p-3 flex items-center gap-3 min-w-0">
                      <PhotoPlaceholder tag={x._id} src={propertyPhotos(x)[0]} className="rounded-xl shrink-0" style={{ width: 56, height: 56 }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-bold text-ink-900 truncate">{x.title}</div>
                        <div className="text-[12px] text-ink-500 truncate">{propertyLocation(x) || '—'}</div>
                        <div className="flex items-center gap-2 mt-0.5"><span className="text-[13px] font-extrabold text-brand-600">{formatINR(x.price)}</span>{x.isUpcoming && <Tag tone="amber">Upcoming</Tag>}</div>
                      </div>
                      <span className={cx('w-5 h-5 rounded-full grid place-items-center shrink-0', on ? 'bg-brand-600' : 'border-2 border-ink-300')}>{on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</span>
                    </Opt>
                  ); })}
                </div>
              )}
          </div>

          {/* details */}
          <Card className="p-6">
            <h2 className="text-[18px] font-extrabold tracking-tight text-ink-900">Your details</h2>
            <p className="text-[13px] text-ink-500 mt-1 mb-5">Your relationship manager will contact you at these details.</p>
            <div className="grid sm:grid-cols-2 gap-4">
              <FieldRow label="Full Name" required><TextInput icon="user" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" /></FieldRow>
              <FieldRow label="Country of Residence" required>
                <div className="relative">
                  <select aria-label="Country of residence" value={country} onChange={(e) => setCountry(e.target.value)} className="w-full h-12 px-3.5 pr-10 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 appearance-none">
                    {NRI_COUNTRIES.map(([c]) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <Icon name="chevron-down" size={18} color="#94A3B8" className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </FieldRow>
              <FieldRow label="Mobile / WhatsApp" required><TextInput icon="phone" prefix={code} inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 18))} placeholder="Mobile number" /></FieldRow>
              <FieldRow label="Email" hint="For monthly reports and invoices"><TextInput icon="mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></FieldRow>
            </div>
          </Card>
        </div>

        {/* summary */}
        <div className="lg:sticky lg:top-6 space-y-4">
          <Card className="p-5 shadow-sm">
            <div className="text-[12px] font-semibold text-ink-500 uppercase tracking-wide mb-3">Summary</div>
            {p && (
              <div className="flex items-center gap-3 rounded-xl bg-ink-50 p-2.5">
                <PhotoPlaceholder tag={p._id} src={propertyPhotos(p)[0]} className="rounded-lg shrink-0" style={{ width: 44, height: 44 }} />
                <div className="min-w-0"><div className="text-[13px] font-bold text-ink-900 truncate">{p.title}</div><div className="text-[12px] text-ink-500">{formatINR(p.price)}{propertyLocality(p) ? ` · ${propertyLocality(p)}` : ''}</div></div>
              </div>
            )}
            <div className="mt-4 space-y-2.5 text-[13.5px]">
              <div className="flex justify-between"><span className="text-ink-500">Services</span><span className="font-semibold text-ink-900">{svc.size} selected</span></div>
              <div className="flex justify-between gap-4"><span className="text-ink-500">Maintenance charges</span><span className="font-semibold text-ink-900 text-right">Quoted by your RM</span></div>
            </div>
            <div className="mt-4 p-3 rounded-xl bg-brand-50 flex items-start gap-2 text-[12.5px] text-brand-700"><Icon name="calendar-check" size={14} color="#1A6FFF" className="mt-0.5 shrink-0" />Nothing is charged today. Charges start after registration and key handover.</div>
            <button type="button" role="checkbox" aria-checked={agree} onClick={() => setAgree((v) => !v)} className="w-full flex items-start gap-3 mt-4 text-left">
              <span className={cx('w-5 h-5 rounded-md grid place-items-center shrink-0 mt-0.5 transition', agree ? 'bg-brand-600' : 'border-2 border-ink-300 bg-white')}>{agree && <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</span>
              <span className="text-[12.5px] text-ink-600 leading-snug">I agree to the maintenance terms and to be contacted by Builtglory about this request</span>
            </button>
            <FormError message={formError} />
            <Button size="lg" className="w-full mt-4" icon="send" loading={busy} disabled={!ready} onClick={submit}>Submit request</Button>
          </Card>
          <div className="bg-emerald-50 rounded-2xl border border-emerald-100 p-4 flex gap-3">
            <Icon name="shield-check" size={22} color="#059669" className="shrink-0" />
            <div><div className="text-[13px] font-bold text-emerald-800">Every visit on record</div><p className="text-[12px] text-emerald-700 mt-0.5">Each inspection is logged with time-stamped photos and shared with you in the app.</p></div>
          </div>
        </div>
      </div>
    </PageWrap>
  );
}
