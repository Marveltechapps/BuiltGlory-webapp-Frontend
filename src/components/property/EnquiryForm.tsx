'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { PageWrap } from '../ui/PageWrap';
import { PhotoPlaceholder } from '../ui/Photo';
import { FieldRow, FormError, TextInput } from '../ui/FormFields';
import { PageError, PageLoading } from '../ui/StateViews';
import { useProperty } from '../../hooks/useProperties';
import { useBack } from '../../hooks/useNavigation';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { createEnquiry } from '../../services/enquiryService';
import { updateMe } from '../../services/userService';
import { errorMessage } from '../../services/api';
import { NRI_COUNTRIES, NRI_SERVICES, typeLabel } from '../../lib/catalog';
import { isNriMode, setNriMode } from '../../lib/nriMode';
import { cx, digits, formatINR, localMobile } from '../../lib/format';
import { mobileOf } from '../../lib/user';
import { propertyPhotos } from '../../lib/property';
import type { BuyEnquiry, InterestType, PreferredContact } from '../../types/enquiry';

const CONTACTS: Array<[string, PreferredContact]> = [['Phone', 'phone'], ['WhatsApp', 'whatsapp'], ['Email', 'email']];
/** The API's `interestType` enum has no home-loan value: Home Loan is sent as `more_details` and tagged in `enquiryTypes`. */
const INTERESTS: Array<[string, InterestType]> = [['More Details', 'more_details'], ['Price Negotiation', 'price_negotiation'], ['Home Loan', 'more_details']];
const BUDGETS = ['Within listed price', 'Slightly lower', 'Flexible'];
const TIMELINES = ['Immediately', 'Within 3 months', 'Just exploring'];
type NriPlan = 'self' | 'maintain';
const NRI_PLANS: Array<[NriPlan, string, string, string]> = [
  ['self', 'key-round', 'Buy only', "I'll manage it myself or through family in India."],
  ['maintain', 'wrench', 'Buy + Builtglory Maintenance', 'Hand over the keys after registration. We maintain it and send monthly reports.'],
];
const planLabel = (plan: NriPlan | null) => (plan === 'maintain' ? 'Buy + Builtglory Maintenance' : 'Buy only');
/** Every service except tenant search starts ticked (design default). */
const DEFAULT_SERVICES = NRI_SERVICES.map(([, t]) => t).filter((t) => t !== 'Tenant search & rent collection');

function CtaBtn({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => (
        <button type="button" key={o} onClick={() => onPick(o)} className={cx('h-11 rounded-xl text-[13px] font-semibold transition px-2', value === o ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600 hover:bg-ink-200')}>{o}</button>
      ))}
    </div>
  );
}

export function EnquiryForm({ propertyId, nri: nriParam }: { propertyId: string; nri?: boolean }) {
  const router = useRouter();
  const back = useBack(`/properties/${propertyId}`);
  const { user, setUser } = useSession();
  const { toast } = useToast();
  const { data: p, loading, error, reload } = useProperty(propertyId);
  const [done, setDone] = useState<BuyEnquiry | null>(null);
  const [contact, setContact] = useState('WhatsApp');
  const [intent, setIntent] = useState('More Details');
  const [budget, setBudget] = useState('Within listed price');
  const [timeline, setTimeline] = useState('Within 3 months');
  const [msg, setMsg] = useState('');
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(mobileOf(user));
  const [email, setEmail] = useState(user?.email ?? '');
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  // NRI buyers choose how the home will be managed; the choice travels in `enquiryTypes`.
  const [asNri, setAsNri] = useState(() => !!nriParam || isNriMode());
  const [plan, setPlan] = useState<NriPlan | null>(null);
  const [country, setCountry] = useState(NRI_COUNTRIES[0]![0]);
  const [svc, setSvc] = useState<Set<string>>(() => new Set(DEFAULT_SERVICES));
  const toggleSvc = (t: string) => setSvc((s0) => { const n = new Set(s0); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  const nriReady = !asNri || plan === 'self' || (plan === 'maintain' && svc.size > 0);

  if (loading && !p) return <PageLoading label="Loading property" />;
  if (error || !p) return <PageError message={error ?? 'Property not found.'} onRetry={reload} />;

  if (done) return (
    <PageWrap className="!max-w-[560px]">
      <Card className="p-8 text-center mt-6">
        <div className="w-24 h-24 rounded-full bg-emerald-50 grid place-items-center mx-auto ring-8 ring-emerald-50/60"><Icon name="check" size={44} color="#059669" strokeWidth={2.5} /></div>
        <h1 className="text-[24px] font-extrabold tracking-tight text-ink-900 mt-6">Enquiry submitted!</h1>
        <p className="text-[14px] text-ink-500 mt-2">Our advisor will call you within an hour.<br />Track it anytime in <button type="button" onClick={() => router.push('/enquiries')} className="text-brand-600 font-semibold">My Enquiries</button>.</p>
        {asNri && (
          <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 mt-6 text-left flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-white grid place-items-center shrink-0"><Icon name={plan === 'maintain' ? 'wrench' : 'key-round'} size={18} color="#1259D4" /></div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-ink-500">NRI purchase · your choice</div>
              <div className="text-[14.5px] font-bold text-ink-900">{planLabel(plan)}</div>
              <p className="text-[12.5px] text-ink-700 mt-0.5">{plan === 'maintain' ? `${svc.size} services selected. Your relationship manager shares the maintenance quote before handover; nothing is charged now.` : "You'll manage the property yourself. You can still add Builtglory Maintenance any time before handover."}</p>
            </div>
          </div>
        )}
        <div className="rounded-2xl bg-ink-50 p-5 mt-4 text-left">
          <div className="text-[12px] font-semibold text-ink-500 uppercase tracking-wide mb-3">What happens next</div>
          <div className="space-y-2.5">
            {['Advisor calls within 1 hour', asNri ? 'Video tour and documents shared online' : 'Property details & documents shared', 'Site visit unlocked for this property', ...(asNri && plan === 'maintain' ? ['After registration, keys handed to Builtglory for maintenance'] : [])].map((t) => (
              <div key={t} className="flex items-center gap-2.5 text-[13.5px] text-ink-700"><Icon name="circle-check" size={17} color="#1A6FFF" />{t}</div>
            ))}
          </div>
        </div>
        <Button size="lg" className="w-full mt-6" icon="inbox" onClick={() => router.push('/enquiries')}>View My Enquiries</Button>
        <div className="grid grid-cols-2 gap-2.5 mt-2.5">
          <Button variant="outline" size="sm" onClick={() => router.push(`/properties/${p._id}`)}>View Property</Button>
          <Button variant="outline" size="sm" icon="calendar" onClick={() => router.push(`/properties/${p._id}/visit?enquiryId=${done._id}`)}>Schedule a Visit</Button>
        </div>
      </Card>
    </PageWrap>
  );

  const accountMobile = localMobile(user?.mobileNumber || user?.phone);
  const submit = async () => {
    if (submitLock.current || submitting) return;
    submitLock.current = true;
    setFormError(null);
    if (name.trim().length < 2) { setFormError('Enter your full name.'); submitLock.current = false; return; }
    if (digits(phone) !== accountMobile) { setFormError('Enquiries use your verified mobile number. To use a different number, change it from Profile → Change Phone Number.'); submitLock.current = false; return; }
    if (contact === 'Email' && !email.trim()) { setFormError('Add an email address to be contacted by email.'); submitLock.current = false; return; }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) { setFormError('Enter a valid email address.'); submitLock.current = false; return; }
    if (!nriReady) { setFormError('Choose Buy only or Buy + Builtglory Maintenance to continue.'); submitLock.current = false; return; }
    setSubmitting(true);
    try {
      const nameChanged = name.trim() !== (user?.name ?? '');
      const emailChanged = email.trim() !== (user?.email ?? '') && email.trim() !== '';
      if (nameChanged || emailChanged) {
        const updated = await updateMe({ ...(nameChanged ? { name: name.trim() } : {}), ...(emailChanged ? { email: email.trim() } : {}) });
        setUser(updated);
      }
      const enquiry = await createEnquiry({
        propertyId: p._id,
        enquiryTypes: [
          `Interest: ${intent}`, `Budget: ${budget}`, `Planning to buy: ${timeline}`,
          ...(asNri ? [`NRI plan: ${planLabel(plan)}`, `NRI country: ${country}`, ...(plan === 'maintain' ? [...svc].map((t) => `NRI service: ${t}`) : [])] : []),
        ],
        preferredContact: CONTACTS.find(([l]) => l === contact)?.[1] ?? 'whatsapp',
        interestType: INTERESTS.find(([l]) => l === intent)?.[1] ?? 'more_details',
        preferredVisitTime: null,
        additionalMessage: msg.trim() || null,
      });
      setNriMode(asNri);
      setDone(enquiry);
      toast('Enquiry submitted');
    } catch (e) {
      setFormError(errorMessage(e, 'Could not submit your enquiry.'));
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} aria-label="Back" className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-500 hover:text-brand-600 mb-4"><Icon name="arrow-left" size={16} />Submit Enquiry</button>
      <Card className="p-6">
        <div className="flex items-center gap-3 rounded-2xl bg-brand-50 border border-brand-100 p-3">
          <PhotoPlaceholder tag={p._id} src={propertyPhotos(p)[0]} className="rounded-xl shrink-0" style={{ width: 56, height: 56 }} />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-ink-900 truncate">{p.title}</div>
            <div className="text-[12.5px] font-semibold text-brand-600 mt-0.5">{formatINR(p.price)} · {typeLabel(p.type)}</div>
            <div className="text-[11px] text-ink-400">Ref ID: {p.referenceId}</div>
          </div>
        </div>

        {/* NRI buyer: choose how the home will be managed (required) */}
        <button type="button" onClick={() => { setAsNri((v) => !v); setPlan(null); }} role="switch" aria-checked={asNri} className="w-full flex items-center gap-3 mt-5 p-3.5 rounded-xl border border-ink-200 hover:border-ink-300 transition text-left">
          <div className="w-10 h-10 rounded-full bg-brand-50 grid place-items-center shrink-0"><Icon name="globe" size={18} color="#1259D4" /></div>
          <div className="flex-1 min-w-0"><div className="text-[14px] font-bold text-ink-900">Buying from abroad (NRI)</div><div className="text-[12px] text-ink-500">NRI buyers choose how the home will be managed after purchase</div></div>
          <span className={cx('w-11 h-6 rounded-full p-0.5 transition shrink-0', asNri ? 'bg-brand-600' : 'bg-ink-300')}><span className={cx('block w-5 h-5 rounded-full bg-white shadow transition', asNri ? 'translate-x-5' : '')}></span></span>
        </button>
        {asNri && (
          <div className="mt-4">
            <div className="text-[15px] font-extrabold text-ink-900">How will you manage this home? <span className="text-rose-600">*</span></div>
            <p className="text-[12.5px] text-ink-500 mt-0.5 mb-3">Choose one to continue.</p>
            <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label="How will you manage this home">
              {NRI_PLANS.map(([k, ic, t, d]) => { const on = plan === k; return (
                <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setPlan(k)} className={cx('text-left rounded-xl border p-4 transition', on ? 'border-brand-600 bg-brand-50/60 ring-2 ring-brand-100' : 'border-ink-200 hover:border-brand-300')}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-full bg-white border border-ink-200 grid place-items-center"><Icon name={ic} size={18} color="#1259D4" /></div>
                    <span className={cx('w-5 h-5 rounded-full grid place-items-center shrink-0', on ? 'bg-brand-600' : 'border-2 border-ink-300')}>{on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</span>
                  </div>
                  <div className="text-[14.5px] font-bold text-ink-900 mt-3">{t}</div>
                  <p className="text-[12.5px] text-ink-600 mt-1 leading-snug">{d}</p>
                  {k === 'maintain' && <div className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-bold text-amber-700 bg-amber-50 rounded px-1.5 py-0.5">Charges apply</div>}
                </button>
              ); })}
            </div>
            {plan === 'maintain' && (
              <div className="mt-4 rounded-xl border border-ink-200 p-4">
                <div className="text-[13.5px] font-bold text-ink-900">Services you need</div>
                <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1 mt-2">
                  {NRI_SERVICES.map(([ic, t]) => { const on = svc.has(t); return (
                    <button key={t} type="button" role="checkbox" aria-checked={on} onClick={() => toggleSvc(t)} className="flex items-center gap-2.5 py-1.5 text-left">
                      <span className={cx('w-[18px] h-[18px] rounded-[5px] grid place-items-center shrink-0', on ? 'bg-brand-600' : 'border-2 border-ink-300')}>{on && <Icon name="check" size={12} color="#fff" strokeWidth={3} />}</span>
                      <Icon name={ic} size={15} color="#1259D4" /><span className="text-[13px] text-ink-800">{t}</span>
                    </button>
                  ); })}
                </div>
                <div className="mt-3 p-3 rounded-lg bg-ink-50 flex items-start gap-2 text-[12px] text-ink-600"><Icon name="info" size={14} color="#64748B" className="mt-0.5 shrink-0" />Maintenance charges apply, based on property size and the services you select. Your relationship manager shares the quote before handover. Nothing is charged now.</div>
              </div>
            )}
          </div>
        )}

        <div className="text-[15px] font-extrabold text-ink-900 mt-6 mb-3">Your Details</div>
        <div className="space-y-4">
          <FieldRow label="Full Name" required><TextInput icon="user" value={name} onChange={(e) => setName(e.target.value)} /></FieldRow>
          {asNri && (
            <FieldRow label="Country of Residence" required>
              <div className="relative">
                <select aria-label="Country of residence" value={country} onChange={(e) => setCountry(e.target.value)} className="w-full h-12 px-3.5 pr-10 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 appearance-none">
                  {NRI_COUNTRIES.map(([c]) => <option key={c} value={c}>{c}</option>)}
                </select>
                <Icon name="chevron-down" size={18} color="#94A3B8" className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </FieldRow>
          )}
          <FieldRow label={asNri ? 'Mobile / WhatsApp' : 'Mobile'} required><TextInput icon="phone" prefix="+91" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} /></FieldRow>
          <FieldRow label="Email (Optional)"><TextInput icon="mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></FieldRow>
        </div>

        <div className="text-[13px] font-semibold text-ink-700 mt-5 mb-2">Preferred Contact</div>
        <CtaBtn options={CONTACTS.map(([l]) => l)} value={contact} onPick={setContact} />

        <div className="text-[14px] font-extrabold text-brand-700 mt-6 mb-2">I&apos;m interested in</div>
        <CtaBtn options={INTERESTS.map(([l]) => l)} value={intent} onPick={setIntent} />

        <div className="text-[13px] font-semibold text-ink-700 mt-5 mb-2">Budget</div>
        <CtaBtn options={BUDGETS} value={budget} onPick={setBudget} />
        <div className="text-[13px] font-semibold text-ink-700 mt-5 mb-2">Planning to buy</div>
        <CtaBtn options={TIMELINES} value={timeline} onPick={setTimeline} />
        <div className="mt-4 p-3 rounded-xl bg-brand-50 flex items-start gap-2 text-[12.5px] text-brand-700"><Icon name="info" size={14} color="#1A6FFF" className="mt-0.5 shrink-0" />Site visits are booked separately once your enquiry is submitted.</div>

        <div className="text-[13px] font-semibold text-ink-700 mt-5 mb-2">Additional Message (Optional)</div>
        <div className="relative">
          <textarea rows={3} maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Any specific requirements or questions?" className="w-full p-3.5 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 resize-none" />
          <span className="absolute bottom-2.5 right-3.5 text-[11px] text-ink-400">{msg.length}/500</span>
        </div>

        <button type="button" onClick={() => setAgree((v) => !v)} className="w-full flex items-start gap-3 mt-4 text-left">
          <span className={cx('w-5 h-5 rounded-md grid place-items-center shrink-0 mt-0.5 transition', agree ? 'bg-brand-600' : 'border-2 border-ink-300 bg-white')}>{agree && <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</span>
          <span className="text-[12.5px] text-ink-600 leading-snug">I agree to be contacted by Builtglory regarding this enquiry</span>
        </button>
        <div className="mt-4 p-3 rounded-xl bg-ink-50 flex items-start gap-2 text-[12px] text-ink-500"><Icon name="lock" size={14} color="#94A3B8" className="mt-0.5 shrink-0" />Your information is secure and stays with Builtglory.</div>

        {asNri && !plan && <div className="mt-4 p-3 rounded-xl bg-amber-50 flex items-start gap-2 text-[12.5px] text-amber-800"><Icon name="circle-alert" size={14} color="#B45309" className="mt-0.5 shrink-0" />Choose Buy only or Buy + Builtglory Maintenance to continue.</div>}
        <FormError message={formError} />
        <Button size="lg" className="w-full mt-4" icon="send" loading={submitting} disabled={!agree || !name.trim() || !phone.trim() || !nriReady} onClick={() => void submit()}>Submit Enquiry</Button>
      </Card>
    </PageWrap>
  );
}
