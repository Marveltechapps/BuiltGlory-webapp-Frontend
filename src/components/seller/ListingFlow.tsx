'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { BrandLogo } from '../ui/LogoMark';
import { Button } from '../ui/Button';
import { Card, Empty } from '../ui/Card';
import { PageWrap, SectionHead } from '../ui/PageWrap';
import { ThumbFill, Wave, gradFor } from '../ui/Photo';
import { FieldRow, FormError, TextInput } from '../ui/FormFields';
import { PageError, PageLoading } from '../ui/StateViews';
import { useSellerActivity } from '../../hooks/useSellRequests';
import { useRecordRefresh, useSellerRealtime, useStatusPoll } from '../../lib/realtime';
import { CustomerRequestsPanel } from '../shared/CustomerRequestsPanel';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useBack } from '../../hooks/useNavigation';
import { useCountdown } from '../../hooks/useCountdown';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { confirmPayoutSchedule, confirmRegistration, decideOffer, getMarketEstimate, listSellerDocuments, sendSellerMessage, submitSellRequest, updateSellRequest } from '../../services/sellRequestService';
import { documentReadUrl, uploadDocument } from '../../services/documentService';
import { updateMe } from '../../services/userService';
import { errorMessage } from '../../services/api';
import { cx, formatINR, formatRupees, longDate, mediumDate } from '../../lib/format';
import { fileError } from '../../lib/files';
import { LISTING_STEPS, dealConfirmed, listingGroup, listingSold, listingStepIndex, listingStepTimes, listingStepVisual, offerAccepted, sellerAgreed } from '../../lib/pipelines';
import { acquisitionStageLabel, daysBetween, listingArea, listingChips, listingConfig, listingFloor, listingStatusLabel } from '../../lib/listing';
import { typeLabel } from '../../lib/catalog';
import { PhotoPlaceholder } from '../ui/Photo';
import type { RegistrationAppointment, SellDocument, SellerActivity } from '../../types/sellRequest';

function useListing(id: string) {
  const back = useBack(`/listings/${id}`);
  const q = useSellerActivity(id, true);
  useSellerRealtime(id, q.setData);
  useRecordRefresh(q.reload, [{ type: 'sell_request', id }]);
  useStatusPoll(q.reload, q.data != null && !listingSold(q.data.sellRequest, q.data));
  const gate = q.loading && !q.data ? <PageLoading label="Loading listing" /> : q.error || !q.data ? <PageError message={q.error ?? 'Listing not found.'} onRetry={q.reload} /> : null;
  return { a: q.data, gate, back, reload: q.reload };
}

const title = (a: SellerActivity) => a.sellRequest.propertyTitle || 'My listing';

/** The seller can still answer the current offer. Older APIs omit `actionable`, so fall back to the recorded answer. */
const canAnswer = (a: SellerActivity) => Boolean(a.offer) && (a.offer?.actionable ?? !offerAccepted(a)) && !dealConfirmed(a);

/** Where the current offer stands once the seller can no longer answer it. */
const offerStatusNote = (a: SellerActivity) => {
  if (dealConfirmed(a)) return 'Builtglory confirmed the deal.';
  if (!a.offer) return 'Builtglory prepares an offer after inspection and legal verification.';
  if (canAnswer(a)) return 'Builtglory is waiting for your answer to its offer.';
  if (sellerAgreed(a)) return 'You accepted this offer. Builtglory will confirm the deal and share the term sheet.';
  const status = a.offer?.status ?? a.acquisition?.negotiation?.status;
  if (status === 'seller_countered' || status === 'countered') return `Your counter${a.offer?.counterAmount ? ` of ${formatINR(a.offer.counterAmount)}` : ''} is with Builtglory.`;
  if (status === 'seller_rejected' || status === 'rejected') return 'You declined this offer. Builtglory may send a revised one.';
  return 'This offer can no longer be answered. Builtglory will be in touch.';
};

/** Shown where the seller cannot act: bank, payout and registration before Builtglory confirms, or an offer already answered. */
function AwaitingConfirmation({ id, a }: { id: string; a: SellerActivity }) {
  const router = useRouter();
  const confirmed = dealConfirmed(a);
  return (
    <PageWrap className="!max-w-[760px]">
      <Empty icon={confirmed ? 'handshake' : 'hourglass'} title={confirmed ? 'Deal confirmed' : 'Builtglory has not confirmed this deal yet'} sub={offerStatusNote(a)}
        action={<Button variant="outline" onClick={() => router.push(confirmed ? `/listings/${id}/deal-confirmed` : `/listings/${id}/offer`)}>{confirmed ? 'View deal' : 'View offer'}</Button>} />
    </PageWrap>
  );
}

function NoOffer({ id }: { id: string }) {
  const router = useRouter();
  return (
    <PageWrap className="!max-w-[760px]">
      <Empty icon="handshake" title="No offer yet" sub="Builtglory prepares an offer after inspection and legal verification. We'll notify you as soon as it's ready."
        action={<Button variant="outline" onClick={() => router.push(`/listings/${id}`)}>View listing status</Button>} />
    </PageWrap>
  );
}

const DOC_ROWS: Array<[string, string]> = [
  ['sale_deed', 'Sale deed'],
  ['khata_certificate', 'Khata certificate'],
  ['property_tax_receipt', 'Property tax receipt'],
  ['identity_proof', 'Identity proof'],
];

function SellerDocuments({ id, listing, onChanged }: { id: string; listing: SellerActivity['sellRequest']; onChanged: () => void }) {
  const { toast, toastError } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef<string>('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [resubmitting, setResubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stored = listing.documents ?? [];
  const editable = listing.status === 'changes_requested' || listing.status === 'draft';
  const rows = stored.length
    ? stored.map((d, i) => ({ key: d.docKey || d.name || `doc-${i}`, label: d.name || d.docKey || 'Document', status: d.status || 'uploaded' }))
    : DOC_ROWS.map(([key, label]) => ({ key, label, status: 'missing' as const }));
  const flagged = rows.some((r) => r.status === 'rejected' || r.status === 'missing');
  if (!stored.length && listing.status !== 'changes_requested') return null;

  const replace = async (file: File, key: string) => {
    const message = fileError(file, 'document');
    if (message) { setErr(`${file.name}: ${message}`); return; }
    setBusyKey(key);
    setErr(null);
    try {
      const saved = await uploadDocument(file, 'sell_request', id, 'legal', key);
      const base: SellDocument[] = stored.length
        ? stored.map((d) => ({ documentId: d.documentId, docKey: d.docKey, name: d.name, status: d.status, fileUrl: d.fileUrl }))
        : DOC_ROWS.map(([docKey, name]) => ({ docKey, name, status: 'missing' as const }));
      const next = base.some((d) => (d.docKey || d.name) === key)
        ? base.map((d) => ((d.docKey || d.name) === key ? { ...d, documentId: saved._id, docKey: key, name: rows.find((r) => r.key === key)?.label || key, status: 'uploaded' as const, fileUrl: saved.url } : d))
        : [...base, { documentId: saved._id, docKey: key, name: key, status: 'uploaded' as const, fileUrl: saved.url }];
      await updateSellRequest(id, { documents: next, ...(listing.photos?.length ? { photos: listing.photos } : {}) });
      toast('Document uploaded', 'paperclip');
      onChanged();
    } catch (e) {
      setErr(errorMessage(e, 'Could not upload that document.'));
    } finally {
      setBusyKey(null);
    }
  };

  const resubmit = async () => {
    if (resubmitting) return;
    setResubmitting(true);
    setErr(null);
    try {
      await submitSellRequest(id);
      toast('Submitted for review');
      onChanged();
    } catch (e) {
      setErr(errorMessage(e, 'Could not resubmit this listing.'));
      toastError(errorMessage(e, 'Could not resubmit this listing.'));
    } finally {
      setResubmitting(false);
    }
  };

  return (
    <Card className="p-5 mt-3">
      <h3 className="text-[15px] font-bold text-ink-900">Ownership documents</h3>
      <p className="text-[12.5px] text-ink-500 mt-1 mb-3">{editable ? 'PDF, JPG, or PNG. Maximum 25 MB. Replacing a file uploads it and keeps it on this listing.' : 'Documents stored with this listing.'}</p>
      <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png" hidden onChange={(ev) => { const file = ev.target.files?.[0]; ev.target.value = ''; if (file && target.current) void replace(file, target.current); }} />
      <div className="space-y-2">
        {rows.map((row) => {
          const bad = row.status === 'rejected' || row.status === 'missing';
          return (
            <div key={row.key} className={cx('flex items-center gap-3 rounded-xl border p-3', bad ? 'border-rose-200 bg-rose-50' : 'border-ink-200')}>
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-bold text-ink-900">{row.label}</div>
                <div className={cx('text-[12px] capitalize', bad ? 'text-rose-600' : 'text-ink-500')}>{row.status.replace(/_/g, ' ')}</div>
              </div>
              {editable && (
                <button type="button" disabled={busyKey === row.key} onClick={() => { target.current = row.key; inputRef.current?.click(); }} className="h-9 px-3 rounded-lg border border-ink-200 bg-white text-[12.5px] font-bold text-ink-800 hover:border-brand-300 disabled:opacity-50">
                  {busyKey === row.key ? 'Uploading…' : bad ? 'Upload' : 'Replace'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {err && <p className="text-[12.5px] font-medium text-rose-600 mt-3">{err}</p>}
      {editable && listing.status === 'changes_requested' && (
        <Button className="mt-4" loading={resubmitting} disabled={flagged || Boolean(busyKey)} onClick={() => void resubmit()}>Resubmit for review</Button>
      )}
    </Card>
  );
}

// ── LISTING STATUS (12-step pipeline) ────────────────────────
export function ListingStatus({ id }: { id: string }) {
  const router = useRouter();
  const back = useBack('/listings');
  const q = useSellerActivity(id, true);
  useSellerRealtime(id, q.setData);
  useRecordRefresh(q.reload, [{ type: 'sell_request', id }]);
  useStatusPoll(q.reload, q.data != null && q.data.sellRequest.status !== 'sold' && q.data.acquisition?.stage !== 'acquired');
  if (q.loading && !q.data) return <PageLoading label="Loading listing" />;
  if (q.error || !q.data) return <PageError message={q.error ?? 'Listing not found.'} onRetry={q.reload} />;
  const a = q.data;
  const l = a.sellRequest;
  const curIdx = listingStepIndex(l, a);
  const allDone = curIdx >= LISTING_STEPS.length;
  const cur = LISTING_STEPS[Math.min(curIdx, LISTING_STEPS.length - 1)]!;
  const hasOffer = Boolean(a.offer);
  const group = listingGroup(l);
  const upcoming = group === 'upcoming';
  const times = listingStepTimes(a);
  const details: Array<[string, string]> = [
    ['Type', typeLabel(l.propertyType)], ['Configuration', listingConfig(l) ?? '—'], ['Built-up area', listingArea(l) ?? '—'], ['Facing', l.specifications?.facing ?? '—'],
    ['Floor', listingFloor(l) ?? '—'], ['Property age', l.specifications?.propertyAge ?? '—'], ['Submitted', mediumDate(l.submittedAt) || '—'],
    ['Status', listingStatusLabel(l.status)],
  ];
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-1"><Icon name="arrow-left" size={18} />Listing Status</button>
      <p className="text-[13px] text-ink-500 mb-5 ml-7">{LISTING_STEPS.length}-step pipeline</p>
      <Card className="p-4 flex items-center gap-4">
        <div className={cx('w-16 h-16 rounded-2xl bg-gradient-to-br grid place-items-start p-2 shrink-0 relative overflow-hidden group', gradFor(l._id))}><ThumbFill src={l.photos?.[0]} />
          <span className={cx('relative text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white capitalize', upcoming ? 'text-amber-600' : 'text-emerald-600')}>{group === 'draft' ? 'draft' : group}</span>
          <Wave />
        </div>
        <div><h3 className="text-[16px] font-bold text-ink-900">{title(a)}</h3><div className="text-[13px] text-ink-500">{[l.address?.locality, l.address?.city].filter(Boolean).join(', ') || '—'}</div><div className="text-[15px] font-extrabold text-brand-600 mt-0.5">{l.askingPrice ? formatINR(l.askingPrice) : '—'}</div></div>
      </Card>
      <Card className="p-5 mt-3">
        <h3 className="text-[15px] font-bold text-ink-900 mb-3">Property details</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {details.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-ink-50 p-3"><div className="text-[11px] font-semibold text-ink-400 uppercase tracking-wide">{k}</div><div className="text-[13.5px] font-bold text-ink-900 mt-0.5">{v}</div></div>
          ))}
        </div>
      </Card>
      <div className="grid grid-cols-3 gap-3 mt-3">
        {[[(l.metrics?.views ?? 0).toLocaleString(), 'Views'], [String(a.metrics.enquiryCount), 'Enquiries'], [allDone ? 'Done' : `Step ${curIdx + 1}`, `of ${LISTING_STEPS.length}`]].map(([v, s]) => (
          <Card key={s} className="p-4 text-center"><div className="text-[20px] font-extrabold text-ink-900">{v}</div><div className="text-[12px] text-ink-400">{s}</div></Card>
        ))}
      </div>
      {l.status === 'rejected' || l.status === 'changes_requested' ? (
        <Card className="flex items-center gap-3 p-4 mt-3 !border-amber-200 bg-amber-50">
          <div className="w-11 h-11 rounded-full bg-amber-500 grid place-items-center shrink-0"><Icon name="triangle-alert" size={20} color="#fff" /></div>
          <div><div className="text-[13.5px] font-bold text-ink-900">{l.status === 'rejected' ? 'Listing rejected' : 'Changes requested'}</div><div className="text-[12.5px] text-amber-700">{l.rejectionReason || l.changeRequests?.join(' · ') || 'Our team will contact you with details.'}</div></div>
        </Card>
      ) : (
        <Card className="flex items-center gap-3 p-4 mt-3">
          <div className="w-11 h-11 rounded-full bg-brand-600 grid place-items-center shrink-0"><Icon name="zap" size={20} color="#fff" /></div>
          <div><div className="text-[13.5px] font-bold text-ink-900">{allDone ? `All ${LISTING_STEPS.length} steps complete` : `Step ${curIdx + 1} of ${LISTING_STEPS.length} · ${cur.t}`}</div><div className="text-[12.5px] text-brand-600">{allDone ? 'Sale complete' : l.status === 'draft' ? 'Draft — submit your listing to start verification' : cur.note}</div></div>
        </Card>
      )}
      <SellerDocuments id={id} listing={l} onChanged={q.reload} />
      {l.status !== 'draft' && !listingSold(l, a) && <CustomerRequestsPanel entityType="sell_request" entityId={id} />}
      <div className="mt-5 space-y-2.5">
        {LISTING_STEPS.map((s, i) => {
          const visual = listingStepVisual(i, curIdx, l);
          const done = visual === 'done';
          const current = visual === 'current';
          const bad = visual === 'rejected' || visual === 'failed';
          const when = times[i];
          return (
            <div key={s.t} onClick={() => hasOffer && router.push(listingSold(l, a) ? `/listings/${id}/sold` : `/listings/${id}/offer`)} className={cx('flex items-center gap-3 rounded-2xl border p-3.5', hasOffer && 'cursor-pointer', done ? 'bg-emerald-50 border-emerald-100' : bad ? 'bg-rose-50 border-rose-200' : current ? 'bg-brand-50 border-brand-200' : 'bg-white border-ink-200 opacity-60')}>
              <div className={cx('w-8 h-8 rounded-full grid place-items-center shrink-0', done ? 'bg-emerald-500' : bad ? 'bg-rose-500' : current ? 'bg-brand-600' : 'bg-ink-200')}><Icon name={done ? 'check' : bad ? 'x' : current ? 'loader' : 'circle'} size={16} color="#fff" /></div>
              <div className="flex-1 min-w-0"><div className={cx('text-[14px] font-bold', done ? 'text-emerald-800' : bad ? 'text-rose-700' : 'text-ink-900')}>{s.t}</div><div className="text-[12px] text-ink-500">{when ? `${when} · ${s.note}` : s.note}</div></div>
              <Icon name="chevron-right" size={16} color="#CBD5E1" />
            </div>
          );
        })}
      </div>
    </PageWrap>
  );
}

// ── BUILTGLORY OFFER ─────────────────────────────────────────
function Box({ v, l }: { v: number; l: string }) {
  return <div className="flex-1 rounded-2xl bg-ink-800 py-3 text-center"><div className="text-[26px] font-extrabold text-white tabular-nums">{String(v).padStart(2, '0')}</div><div className="text-[11px] text-white/50 uppercase tracking-wide">{l}</div></div>;
}

export function OfferView({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const { a, gate, back, reload } = useListing(id);
  const countdown = useCountdown(a?.offer?.expiresAt);
  const estimate = useApiQuery((signal) => { void signal; return getMarketEstimate(id); }, [id], Boolean(a?.offer));
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (gate || !a) return gate;
  if (!a.offer) return <NoOffer id={id} />;
  const amount = a.offer.amount;
  const est = estimate.data?.estimatedPrice;
  const delta = est ? Math.round(((amount - est) / est) * 100) : null;
  const open = canAnswer(a);
  const decline = async () => {
    setBusy(true);
    setErr(null);
    try {
      await decideOffer(id, { decision: 'rejected', offerId: a.offer?.offerId, notes: reason.trim() || undefined });
      toast('Offer declined');
      setDeclining(false);
      reload();
    } catch (e) { setErr(errorMessage(e, 'Could not decline the offer.')); } finally { setBusy(false); }
  };
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-0.5"><Icon name="arrow-left" size={18} />Builtglory Offer</button>
      <p className="text-[13px] text-ink-500 mb-5 ml-7">{title(a)}</p>
      <Card className="p-6 text-center border-brand-300 ring-1 ring-brand-100">
        <div className="text-[12px] font-semibold text-ink-400 uppercase tracking-wide">Our offer for your property</div>
        <div className="text-[44px] font-extrabold text-brand-600 leading-none mt-3">{formatINR(amount)}</div>
        {delta !== null && est && <div className={cx('inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded-full mt-4', delta >= 0 ? 'text-emerald-600 bg-emerald-50' : 'text-amber-700 bg-amber-50')}><Icon name="trending-up" size={14} />{Math.abs(delta)}% {delta >= 0 ? 'above' : 'below'} area average ({formatINR(est)})</div>}
      </Card>
      <div className="rounded-3xl bg-ink-900 p-5 mt-4">
        <div className="text-[11px] font-semibold text-white/50 uppercase tracking-wide text-center mb-3">{countdown ? 'Offer expires in' : 'Offer validity'}</div>
        {countdown ? <div className="flex gap-3"><Box v={countdown.h} l="hrs" /><Box v={countdown.m} l="min" /><Box v={countdown.s} l="sec" /></div>
          : <div className="text-center text-[14px] font-semibold text-white/80 py-3">No expiry has been set for this offer</div>}
      </div>
      <div className="rounded-2xl bg-ink-50 p-4 text-[13px] text-ink-600 leading-relaxed mt-4">This offer is based on Builtglory&apos;s AI valuation, recent area transactions and your property&apos;s condition. Accept it, negotiate with a counter offer, or decline. Builtglory confirms the deal after you accept.</div>
      {dealConfirmed(a) ? (
        <Button size="lg" className="w-full mt-5" icon="handshake" onClick={() => router.push(`/listings/${id}/deal-confirmed`)}>Deal confirmed · View deal</Button>
      ) : open ? (
        <>
          <div className="grid grid-cols-2 gap-3 mt-5">
            <Button variant="outline" size="lg" onClick={() => router.push(`/listings/${id}/counter`)}>Negotiate</Button>
            <Button size="lg" className="!bg-emerald-600 hover:!bg-emerald-700" onClick={() => router.push(`/listings/${id}/accept-offer`)}>Accept Offer</Button>
          </div>
          <button type="button" onClick={() => { setErr(null); setDeclining(true); }} className="w-full h-11 mt-2.5 rounded-xl text-[14px] font-semibold text-rose-600 hover:bg-rose-50 transition">Decline offer</button>
        </>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 mt-5"><Icon name="clock" size={18} color="#D97706" /><div className="text-[13.5px] font-semibold text-amber-800">{offerStatusNote(a)}</div></div>
      )}
      {declining && (
        <div className="fixed inset-0 z-[95] grid place-items-center p-4" onClick={() => !busy && setDeclining(false)}>
          <div className="absolute inset-0 bg-ink-900/45 fade-in"></div>
          <div role="dialog" aria-modal="true" aria-label="Decline offer" className="relative bg-white rounded-3xl w-full max-w-[420px] p-6 shadow-2xl" style={{ animation: 'fadeIn .22s ease-out' }} onClick={(e) => e.stopPropagation()}>
            <h2 className="text-[19px] font-extrabold tracking-tight text-ink-900">Decline {formatINR(amount)}?</h2>
            <p className="text-[13.5px] text-ink-500 mt-1.5">Your listing stays with Builtglory. They may come back with a revised offer.</p>
            <textarea rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" className="w-full p-3.5 mt-4 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 resize-none" />
            <FormError message={err} />
            <Button variant="danger" size="lg" className="w-full mt-4" loading={busy} onClick={() => void decline()}>Decline Offer</Button>
            <button type="button" disabled={busy} onClick={() => setDeclining(false)} className="w-full h-12 rounded-xl bg-ink-50 text-[14px] font-semibold text-ink-700 mt-2.5 hover:bg-ink-100 transition">Go Back</button>
          </div>
        </div>
      )}
    </PageWrap>
  );
}

// ── ACCEPT OFFER ─────────────────────────────────────────────
export function AcceptOffer({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const { a, gate, back } = useListing(id);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (gate || !a) return gate;
  if (!a.offer) return <NoOffer id={id} />;
  if (!canAnswer(a)) return <AwaitingConfirmation id={id} a={a} />;
  const amount = formatINR(a.offer.amount);
  const accept = async () => {
    setBusy(true);
    setErr(null);
    try {
      await decideOffer(id, { decision: 'accepted', offerId: a.offer?.offerId });
      toast('Offer accepted — Builtglory will confirm the deal');
      router.push(`/listings/${id}`);
    } catch (e) { setErr(errorMessage(e, 'Could not accept the offer.')); setBusy(false); }
  };
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-5"><Icon name="arrow-left" size={18} />Accept Offer</button>
      <Card className="p-6 text-center">
        <div className="text-[13px] text-ink-500">You are accepting Builtglory&apos;s offer of</div>
        <div className="text-[32px] font-extrabold text-brand-600 mt-2">{amount}</div>
      </Card>
      <div className="rounded-2xl bg-ink-50 p-4 text-[13px] text-ink-600 leading-relaxed mt-4">Once you accept, Builtglory confirms the deal and shares the term sheet. Bank details, payout and registration open after that confirmation.</div>
      <Button size="lg" className="w-full mt-5" onClick={() => setSheet(true)}>Confirm & Accept</Button>
      {sheet && (
        <div className="fixed inset-0 z-[95] grid place-items-center p-4" onClick={() => !busy && setSheet(false)}>
          <div className="absolute inset-0 bg-ink-900/45 fade-in"></div>
          <div role="dialog" aria-modal="true" className="relative bg-white rounded-3xl w-full max-w-[420px] p-6 shadow-2xl" style={{ animation: 'fadeIn .22s ease-out' }} onClick={(e) => e.stopPropagation()}>
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 grid place-items-center mx-auto"><Icon name="handshake" size={26} color="#059669" /></div>
            <h2 className="text-[19px] font-extrabold tracking-tight text-ink-900 text-center mt-4">Confirm acceptance?</h2>
            <p className="text-[13.5px] text-ink-500 text-center mt-1.5">You&apos;re accepting {amount} for <b className="text-ink-800">{title(a)}</b>. Builtglory will then confirm the deal.</p>
            <FormError message={err} />
            <Button size="lg" className="w-full mt-5" loading={busy} onClick={() => void accept()}>Yes, Accept Offer</Button>
            <button type="button" disabled={busy} onClick={() => setSheet(false)} className="w-full h-12 rounded-xl bg-ink-50 text-[14px] font-semibold text-ink-700 mt-2.5 hover:bg-ink-100 transition">Go Back</button>
          </div>
        </div>
      )}
    </PageWrap>
  );
}

// ── COUNTER OFFER ────────────────────────────────────────────
export function CounterOffer({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const { a, gate, back } = useListing(id);
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (gate || !a) return gate;
  if (!a.offer) return <NoOffer id={id} />;
  if (!canAnswer(a)) return <AwaitingConfirmation id={id} a={a} />;
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await decideOffer(id, { decision: 'countered', offerId: a.offer?.offerId, counterAmount: Number(amt), notes: note.trim() || undefined });
      toast('Counter offer sent');
      router.push(`/listings/${id}/counter-sent`);
    } catch (e) { setErr(errorMessage(e, 'Could not send your counter offer.')); setBusy(false); }
  };
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-5"><Icon name="arrow-left" size={18} />Send Counter Offer</button>
      <div className="flex items-center justify-between rounded-xl bg-ink-50 px-4 h-12 mb-5"><span className="text-[13px] font-semibold text-ink-500">Builtglory&apos;s offer</span><span className="text-[15px] font-extrabold text-ink-900">{formatINR(a.offer.amount)}</span></div>
      <FieldRow label="Your counter offer (₹)" required>
        <TextInput icon="badge-indian-rupee" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 8800000" />
        {amt && <div className="text-[12px] text-brand-600 font-semibold mt-1.5">{formatRupees(Number(amt))}</div>}
      </FieldRow>
      <FieldRow label="Notes (optional)">
        <textarea rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note to support your counter offer…" className="w-full p-3.5 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 resize-none" />
      </FieldRow>
      <FormError message={err} />
      <Button size="lg" className="w-full mt-3" loading={busy} disabled={!amt || Number(amt) <= 0} onClick={() => void submit()}>Submit Counter Offer</Button>
    </PageWrap>
  );
}

// ── COUNTER SENT ─────────────────────────────────────────────
export function CounterSent({ id }: { id: string }) {
  const router = useRouter();
  const { a, gate } = useListing(id);
  if (gate || !a) return gate;
  const counter = a.offer?.counterAmount ? formatRupees(a.offer.counterAmount) : '—';
  return (
    <PageWrap className="!max-w-[520px]">
      <SectionHead title="Counter Offer Sent" />
      <div className="flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4">
        <div className="w-9 h-9 rounded-full bg-amber-100 grid place-items-center shrink-0"><Icon name="loader" size={18} color="#D97706" /></div>
        <div><div className="text-[14px] font-bold text-amber-700">Negotiation in progress</div><div className="text-[12.5px] text-amber-600">Your counter of {counter} is under review.</div></div>
      </div>
      <Card className="divide-y divide-ink-100 mt-4">
        <div className="flex items-center justify-between p-4"><span className="text-[13px] text-ink-500">Builtglory offer</span><span className="text-[14px] font-bold text-ink-900">{a.offer ? formatINR(a.offer.amount) : '—'}</span></div>
        <div className="flex items-center justify-between p-4"><span className="text-[13px] text-ink-500">Your counter</span><span className="text-[14px] font-bold text-brand-600">{counter}</span></div>
      </Card>
      <Button variant="outline" size="lg" className="w-full mt-4" onClick={() => router.push('/listings')}>Back to Sell History</Button>
    </PageWrap>
  );
}

// ── DEAL CONFIRMED + BANK DETAILS ────────────────────────────
interface Bank { holder: string; bank: string; acc: string; acc2: string; ifsc: string; branch: string; upi: string }
const BANK_FIELDS: Array<[keyof Bank, string, boolean, string]> = [
  ['holder', 'Account Holder Name', true, 'As per bank records'], ['bank', 'Bank Name', true, 'e.g. HDFC Bank'],
  ['acc', 'Account Number', true, 'Enter account number'], ['acc2', 'Confirm Account Number', true, 'Re-enter account number'],
  ['ifsc', 'IFSC Code', true, 'e.g. HDFC0001234'], ['branch', 'Branch (optional)', false, 'Branch'], ['upi', 'UPI ID (optional)', false, 'name@bank'],
];

type SellerFile = 'term_sheet' | 'sale_deed' | 'payment_receipt' | 'registration_certificate';
const FILE_LABEL: Record<SellerFile, string> = { term_sheet: 'term sheet', sale_deed: 'sale deed', payment_receipt: 'payment receipt', registration_certificate: 'registration certificate' };
const matchesFile = (kind: SellerFile, type: string, name: string) => {
  const hay = `${type} ${name}`.toLowerCase();
  if (kind === 'payment_receipt') return type === 'payment_proof' || /receipt/.test(hay);
  if (kind === 'registration_certificate') return /certificate/.test(hay);
  return type === kind;
};

async function openSellerFile(listingId: string, kind: SellerFile, fallbackUrl?: string | null) {
  const docs = await listSellerDocuments(listingId);
  const doc = docs.find((item) => matchesFile(kind, item.type, item.name) && (item.url || item.documentId));
  if (!doc) {
    if (fallbackUrl) { window.open(fallbackUrl, '_blank', 'noopener,noreferrer'); return; }
    throw new Error(`The ${FILE_LABEL[kind]} is not ready yet.`);
  }
  if (doc.url) { window.open(doc.url, '_blank', 'noopener,noreferrer'); return; }
  const signed = await documentReadUrl(doc.documentId!);
  window.open(signed.readUrl, '_blank', 'noopener,noreferrer');
}

function TermSheet({ id, a, onClose }: { id: string; a: SellerActivity; onClose: () => void }) {
  const { toastError } = useToast();
  const amount = a.offer?.amount ?? 0;
  const token = a.payoutSchedule.find((x) => x.key === 'token');
  const balance = a.payoutSchedule.find((x) => x.key === 'balance');
  const download = () => { void openSellerFile(id, 'term_sheet').catch((e) => toastError(errorMessage(e, 'The term sheet is not ready yet.'), 'download')); };
  return (
    <div className="fixed inset-0 z-[95] flex flex-col" onClick={onClose}>
      <div className="absolute inset-0 bg-ink-900/60 fade-in"></div>
      <div role="dialog" aria-modal="true" className="relative m-auto bg-white rounded-2xl w-full max-w-[520px] max-h-[88vh] flex flex-col shadow-2xl overflow-hidden" style={{ animation: 'fadeIn .2s ease-out' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 h-14 border-b border-ink-100 shrink-0">
          <Icon name="file-text" size={18} color="#E11D48" /><span className="flex-1 text-[14px] font-bold text-ink-900">Term Sheet.pdf</span>
          <button type="button" aria-label="Download" onClick={download} className="w-9 h-9 rounded-full bg-brand-50 grid place-items-center hover:bg-brand-100 transition"><Icon name="download" size={17} color="#1A6FFF" /></button>
          <button type="button" aria-label="Close" onClick={onClose} className="w-9 h-9 rounded-full bg-ink-100 grid place-items-center hover:bg-ink-200 transition"><Icon name="x" size={17} color="#334155" /></button>
        </div>
        <div className="flex-1 overflow-y-auto bg-ink-100 p-5">
          <div className="bg-white rounded-lg shadow-sm mx-auto p-7" style={{ maxWidth: 400 }}>
            <div className="flex items-center gap-2 pb-4 border-b border-ink-100"><BrandLogo className="h-7 w-auto" /><div className="ml-auto text-[9px] text-ink-500 uppercase tracking-wide">Term Sheet</div></div>
            <div className="text-[15px] font-extrabold text-ink-900 mt-4">Sale Term Sheet</div>
            <div className="text-[10px] text-ink-400">Ref: {a.acquisition?.referenceId || a.sellRequest.referenceId} · {title(a)}</div>
            <div className="space-y-2 mt-4 text-[11px]">
              {[['Property', title(a)], ['Agreed price', amount ? formatINR(amount) : '—'], ['Token amount', token ? formatINR(token.amount) : '—'], ['Balance', balance ? formatINR(balance.amount) : '—'], ['Stage', a.acquisition?.stage ? acquisitionStageLabel(a.acquisition.stage) : listingStatusLabel(a.sellRequest.status)], ['Payment mode', 'Bank transfer (escrow)']].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-dashed border-ink-100 pb-1.5"><span className="text-ink-500">{k}</span><span className="font-bold text-ink-900">{v}</span></div>
              ))}
            </div>
            <div className="h-2"></div>
            {[100, 92, 96, 70].map((w, i) => <div key={i} className="h-2 rounded bg-ink-100 mt-2" style={{ width: `${w}%` }}></div>)}
            <div className="flex justify-between mt-8 pt-4 border-t border-ink-100"><div className="text-[9px] text-ink-400">Seller sign</div><div className="text-[9px] text-ink-400">Builtglory</div></div>
          </div>
        </div>
        <div className="p-4 border-t border-ink-100 shrink-0"><Button size="lg" className="w-full" icon="download" onClick={download}>Download PDF</Button></div>
      </div>
    </div>
  );
}

export function DealConfirmed({ id }: { id: string }) {
  const router = useRouter();
  const { user, setUser } = useSession();
  const { toast } = useToast();
  const { a, gate, back } = useListing(id);
  const [viewer, setViewer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const bd = user?.bankDetails;
  const [b, setB] = useState<Bank>({ holder: bd?.accountHolderName ?? '', bank: bd?.bankName ?? '', acc: '', acc2: '', ifsc: bd?.ifsc ?? '', branch: bd?.branch ?? '', upi: bd?.upiId ?? '' });
  if (gate || !a) return gate;
  if (!a.offer) return <NoOffer id={id} />;
  if (!dealConfirmed(a)) return <AwaitingConfirmation id={id} a={a} />;
  const agreed = a.acquisition?.agreedPrice ?? a.offer.amount;
  const save = async () => {
    setErr(null);
    const acc = b.acc.replace(/\s/g, '');
    if (!b.holder.trim() || !b.bank.trim() || !acc || !b.ifsc.trim()) { setErr('Fill in all required bank details.'); return; }
    if (!/^\d{6,18}$/.test(acc)) { setErr('Enter a valid account number.'); return; }
    if (acc !== b.acc2.replace(/\s/g, '')) { setErr('Account numbers do not match.'); return; }
    if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(b.ifsc.trim())) { setErr('Enter a valid 11-character IFSC code.'); return; }
    setSaving(true);
    try {
      // The API stores only the last four digits of the account number.
      const updated = await updateMe({ bankDetails: { accountHolderName: b.holder.trim(), bankName: b.bank.trim(), accountNumberLast4: acc.slice(-4), ifsc: b.ifsc.trim().toUpperCase(), branch: b.branch.trim() || null, upiId: b.upi.trim() || null } });
      setUser(updated);
      toast('Bank details saved');
      router.push(`/listings/${id}/payment-schedule`);
    } catch (e) { setErr(errorMessage(e, 'Could not save bank details.')); setSaving(false); }
  };
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-5"><Icon name="arrow-left" size={18} />Deal Confirmed</button>
      <Card className="p-5 bg-emerald-50/60 border-emerald-200">
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-[15px]"><Icon name="circle-check" size={20} color="#059669" />Deal confirmed by Builtglory</div>
        <div className="flex items-center justify-between mt-4"><span className="text-[13px] text-ink-500">Final agreed price</span><span className="text-[16px] font-extrabold text-ink-900">{formatINR(agreed)}</span></div>
        <button type="button" onClick={() => setViewer(true)} className="w-full flex items-center gap-3 bg-white border border-ink-200 rounded-xl p-3.5 mt-3 hover:border-brand-300 transition text-left">
          <Icon name="file-text" size={18} color="#E11D48" /><span className="flex-1 text-[13.5px] font-semibold text-ink-900">Term Sheet.pdf</span><Icon name="eye" size={16} color="#94A3B8" />
        </button>
        <div className="flex items-center justify-between mt-3"><span className="text-[13px] text-ink-500">Expected timeline</span><span className="text-[14px] font-bold text-ink-900">21–30 days</span></div>
        <div className="flex items-center gap-2 text-[13px] font-semibold text-emerald-600 mt-3"><Icon name="circle-check" size={16} color="#059669" />Now add your bank details for the payout</div>
      </Card>
      <h3 className="text-[15px] font-bold text-ink-900 mt-6 mb-3">Your bank details for payout</h3>
      {bd?.accountNumberLast4 && <p className="text-[12.5px] text-ink-500 -mt-1 mb-3">Saved account ending ••{bd.accountNumberLast4}. Re-enter the full number to update it.</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        {BANK_FIELDS.map(([k, label, req, ph]) => (
          <div key={k}>
            <label htmlFor={`bank-${k}`} className="block text-[13px] font-bold text-ink-800 mb-1.5">{label}{req && <span className="text-rose-500"> *</span>}</label>
            <input id={`bank-${k}`} value={b[k]} onChange={(e) => setB((o) => ({ ...o, [k]: e.target.value }))} placeholder={ph} inputMode={k === 'acc' || k === 'acc2' ? 'numeric' : undefined} autoComplete="off" className="w-full h-12 px-3.5 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900 placeholder:text-ink-400" />
          </div>
        ))}
      </div>
      <FormError message={err} />
      <Button size="lg" className="w-full mt-5" loading={saving} onClick={() => void save()}>Save Bank Details</Button>
      {viewer && <TermSheet id={id} a={a} onClose={() => setViewer(false)} />}
    </PageWrap>
  );
}

// ── PAYMENT SCHEDULE ─────────────────────────────────────────
export function PaymentSchedule({ id }: { id: string }) {
  const router = useRouter();
  const { toast, toastError } = useToast();
  const { a, gate, back, reload } = useListing(id);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await confirmPayoutSchedule(id);
      toast('Payment schedule confirmed');
      reload();
      router.push(`/listings/${id}/registration`);
    } catch (e) { toastError(errorMessage(e, 'Could not confirm the schedule.')); setBusy(false); }
  };
  if (gate || !a) return gate;
  if (!a.offer) return <NoOffer id={id} />;
  if (!dealConfirmed(a)) return <AwaitingConfirmation id={id} a={a} />;
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-5"><Icon name="arrow-left" size={18} />Payment Schedule</button>
      <div className="space-y-3">
        {a.payoutSchedule.map((item) => (
          <Card key={item.key} className="p-4 flex items-center justify-between">
            <div><div className="text-[14.5px] font-bold text-ink-900">{item.label}</div><div className="flex items-center gap-1.5 text-[12px] text-ink-400 mt-0.5"><Icon name="calendar" size={13} />{item.dueLabel} · <span className={cx('font-semibold capitalize', item.status === 'paid' ? 'text-emerald-600' : 'text-ink-500')}>{item.status}</span></div></div>
            <span className="text-[16px] font-extrabold text-brand-600">{formatINR(item.amount)}</span>
          </Card>
        ))}
        <Card className="p-4 flex items-center justify-between">
          <span className="text-[14.5px] font-bold text-ink-900">Payment Mode</span>
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-600"><Icon name="landmark" size={15} color="#64748B" />Bank Transfer (escrow)</span>
        </Card>
        <div className="rounded-2xl bg-ink-900 p-4 flex items-center justify-between"><span className="text-[12px] font-semibold text-white/50 uppercase tracking-wide">Total</span><span className="text-[20px] font-extrabold text-white">{formatINR(a.offer.amount)}</span></div>
      </div>
      <Button size="lg" className="w-full mt-6" loading={busy} onClick={() => void confirm()}>Confirm Schedule</Button>
    </PageWrap>
  );
}

// ── REGISTRATION APPOINTMENT ─────────────────────────────────
const appointmentParts = (ap: RegistrationAppointment) => {
  if (!ap) return null;
  if (typeof ap === 'string') return { when: ap, time: '', office: '', address: '' };
  const d = ap.date ? new Date(ap.date) : null;
  return { when: d && !Number.isNaN(d.getTime()) ? longDate(d) : String(ap.date ?? ''), time: String(ap.time ?? ''), office: String(ap.office ?? ap.location ?? ''), address: String(ap.address ?? ''), date: d };
};

const icsFor = (summary: string, date: Date, location: string) => {
  const stamp = (x: Date) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(date.getTime() + 2 * 3600000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Builtglory//Web//EN', 'BEGIN:VEVENT', `UID:${date.getTime()}@builtglory`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(date)}`, `DTEND:${stamp(end)}`, `SUMMARY:${summary}`, `LOCATION:${location}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
};

export function Registration({ id }: { id: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const { a, gate, back } = useListing(id);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (gate || !a) return gate;
  if (!dealConfirmed(a)) return <AwaitingConfirmation id={id} a={a} />;
  const docs = a.registration.checklist;
  const toggle = (d: string) => setChecked((s) => { const x = new Set(s); if (x.has(d)) x.delete(d); else x.add(d); return x; });
  const all = docs.length > 0 && checked.size === docs.length;
  const ap = appointmentParts(a.registration.appointment);
  const addToCalendar = () => {
    if (!ap?.date || Number.isNaN(ap.date.getTime())) return;
    const blob = new Blob([icsFor(`Property registration — ${title(a)}`, ap.date, [ap.office, ap.address].filter(Boolean).join(', '))], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'builtglory-registration.ics'; link.click();
    URL.revokeObjectURL(url);
    toast('Added to your calendar', 'calendar-plus');
  };
  const confirm = async () => {
    setBusy(true);
    setErr(null);
    try {
      await confirmRegistration(id, [...checked]);
      await sendSellerMessage(id, `Registration documents ready: ${docs.join(', ')}. I confirm the registration appointment.`);
      toast('Appointment confirmed');
      router.push(listingSold(a.sellRequest, a) ? `/listings/${id}/sold` : `/listings/${id}`);
    } catch (e) { setErr(errorMessage(e, 'Could not confirm the appointment.')); setBusy(false); }
  };
  return (
    <PageWrap className="!max-w-[1120px] web-split">
      <button type="button" onClick={back} className="flex items-center gap-2 text-[15px] font-bold text-ink-900 mb-5"><Icon name="arrow-left" size={18} />Registration Appointment</button>
      <div className="rounded-3xl overflow-hidden border border-ink-200">
        <div className="bg-brand-600 text-white p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-white/70">Appointment</div>
          <div className="text-[24px] font-extrabold mt-0.5">{ap?.when || 'To be scheduled'}</div>
          <div className="text-[13px] text-white/90">{ap?.time || (ap ? '' : 'Builtglory will share the date and time')}</div>
        </div>
        <div className="flex items-start gap-3 p-4">
          <div className="w-10 h-10 rounded-xl bg-brand-50 grid place-items-center shrink-0"><Icon name="landmark" size={20} color="#1A6FFF" /></div>
          <div className="flex-1"><div className="text-[14px] font-bold text-ink-900">{ap?.office || 'Sub-Registrar Office'}</div><div className="text-[12.5px] text-ink-500">{ap?.address || 'Office details will be confirmed with your appointment.'}</div></div>
          {(ap?.office || ap?.address) && <a aria-label="Open map" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([ap.office, ap.address].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer"><Icon name="map-pin" size={18} color="#1A6FFF" /></a>}
        </div>
      </div>
      <h3 className="text-[15px] font-bold text-ink-900 mt-6 mb-3">Documents to carry</h3>
      <div className="space-y-2.5">
        {docs.map((d) => (
          <button type="button" key={d} onClick={() => toggle(d)} className="w-full flex items-center gap-3 bg-white border border-ink-200 rounded-xl p-3.5 text-left hover:border-brand-300 transition">
            <div className={cx('w-5 h-5 rounded-md border-2 grid place-items-center shrink-0', checked.has(d) ? 'bg-brand-600 border-brand-600' : 'border-ink-300')}>{checked.has(d) && <Icon name="check" size={13} color="#fff" strokeWidth={3} />}</div>
            <span className="text-[13.5px] font-medium text-ink-800">{d}</span>
          </button>
        ))}
      </div>
      <FormError message={err} />
      <Button variant="outline" size="lg" className="w-full mt-4" icon="calendar-plus" disabled={!ap?.date || Number.isNaN(ap.date.getTime())} onClick={addToCalendar}>Add to Calendar</Button>
      <Button size="lg" className="w-full mt-3" loading={busy} disabled={!all} onClick={() => void confirm()}>Confirm Appointment</Button>
    </PageWrap>
  );
}

function StatusLine({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return ok
    ? <span className="flex items-center gap-1.5 text-[13px] font-bold text-emerald-600"><Icon name="circle-check" size={15} color="#059669" />{yes}</span>
    : <span className="flex items-center gap-1.5 text-[13px] font-bold text-amber-600"><Icon name="loader" size={15} color="#D97706" />{no}</span>;
}

const docStr = (doc: Record<string, unknown> | undefined, ...keys: string[]) => {
  for (const k of keys) { const v = doc?.[k]; if (typeof v === 'string' && v) return v; }
  return null;
};

// ── SOLD ─────────────────────────────────────────────────────
export function Sold({ id }: { id: string }) {
  const router = useRouter();
  const { toastError } = useToast();
  const { a, gate } = useListing(id);
  if (gate || !a) return gate;
  const l = a.sellRequest;
  const sold = listingSold(l, a);
  const paid = a.payoutSchedule.length > 0 && a.payoutSchedule.every((x) => x.status === 'paid');
  const registered = a.registration.status === 'completed';
  const accepted = offerAccepted(a);
  const confirmed = dealConfirmed(a);
  const doc = a.acquisition?.documentation;
  const salePrice = l.sale?.salePrice ?? a.acquisition?.agreedPrice ?? a.offer?.amount ?? null;
  const soldOn = l.sale?.saleDate ?? (sold ? a.acquisition?.updatedAt : null) ?? null;
  const buyer = l.sale?.buyerName || 'Builtglory';
  const days = daysBetween(l.submittedAt || l.createdAt, soldOn);
  const certificate = doc?.certificate && typeof doc.certificate === 'object' ? docStr(doc.certificate as Record<string, unknown>, 'url') : null;
  const summary: Array<[string, string]> = [
    ['Listed price', l.askingPrice ? formatINR(l.askingPrice) : '—'], ['Final sale price', salePrice ? formatINR(salePrice) : '—'],
    ['Sold on', soldOn ? mediumDate(soldOn) : '—'], ['Time to sell', days ? `${days} days` : '—'],
    ['Buyer', buyer], ['Registration no.', docStr(doc, 'registrationNumber', 'registrationNo', 'regNo') ?? '—'],
  ];
  const timeline: Array<[string, string, boolean]> = [
    ['Listed on Builtglory', mediumDate(l.submittedAt) || '—', true],
    ['Offer accepted', `Verified buyer · ${buyer}`, accepted],
    ['Deal confirmed', confirmed ? 'Confirmed by Builtglory' : 'Awaiting Builtglory', confirmed],
    ['Payment received', paid ? 'Full amount credited' : 'Payout in progress', paid],
    ['Registration completed', registered ? (soldOn ? mediumDate(soldOn) : 'Completed') : 'Awaiting registration', registered],
  ];
  const files: Array<[string, SellerFile, string | null]> = [['Sale Deed', 'sale_deed', null], ['Payment Receipt', 'payment_receipt', null], ['Registration Certificate', 'registration_certificate', certificate]];
  const chips = listingChips(l);
  return (
    <PageWrap className="!max-w-[1120px]">
      <button type="button" onClick={() => router.push('/listings')} className="flex items-center gap-2 text-[13px] font-semibold text-ink-500 hover:text-brand-600 mb-2"><Icon name="arrow-left" size={16} />Sell History</button>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="space-y-5">
          <Card className="p-0 overflow-hidden">
            <PhotoPlaceholder tag={`${l._id}ls`} src={l.photos?.[0]} height={220}>
              {sold && <span className="absolute top-4 left-4 text-[12px] font-extrabold uppercase tracking-wide text-white bg-rose-600 rounded-full px-3 py-1 shadow">Sold out</span>}
            </PhotoPlaceholder>
            <div className="p-5">
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink-900">{title(a)}</h1>
              <div className="text-[13.5px] text-ink-500 flex items-center gap-1 mt-0.5"><Icon name="map-pin" size={14} />{[l.address?.locality, l.address?.city].filter(Boolean).join(', ') || '—'}</div>
              {chips.length > 0 && <div className="flex flex-wrap gap-1.5 mt-3">{chips.map((c) => <span key={c} className="text-[12px] font-semibold text-ink-600 bg-ink-100 rounded-md px-2 py-0.5">{c}</span>)}</div>}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="text-[15px] font-bold text-ink-900 mb-3">Sale summary</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {summary.map(([k, v]) => <div key={k} className="rounded-xl bg-ink-50 p-3"><div className="text-[11px] font-semibold text-ink-400 uppercase tracking-wide">{k}</div><div className="text-[14px] font-bold text-ink-900 mt-0.5">{v}</div></div>)}
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="text-[15px] font-bold text-ink-900 mb-4">Sale timeline</h3>
            <div className="space-y-4">
              {timeline.map(([t, d, done], i) => (
                <div key={t} className="flex items-start gap-3">
                  <div className={cx('w-7 h-7 rounded-full grid place-items-center shrink-0', done ? 'bg-emerald-500' : 'bg-ink-200')}>{done ? <Icon name="check" size={14} color="#fff" strokeWidth={3} /> : <span className="text-[11px] font-bold text-ink-500">{i + 1}</span>}</div>
                  <div className={cx(!done && 'opacity-60')}><div className="text-[14px] font-bold text-ink-900">{t}</div><div className="text-[12.5px] text-ink-500">{d}</div></div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="space-y-4 lg:sticky lg:top-4">
          <Card className="p-6 text-center">
            <div className="relative w-20 h-20 mx-auto"><div className="absolute inset-0 rounded-full bg-emerald-200 pulse-ring"></div><div className="relative w-20 h-20 rounded-full bg-emerald-100 grid place-items-center"><Icon name="circle-check" size={34} color="#059669" /></div></div>
            <h2 className="text-[19px] font-extrabold text-ink-900 mt-4">{sold ? 'Your property has been sold' : 'Sale in progress'}</h2>
            <p className="text-[13px] text-ink-500 mt-1">{sold ? 'Congratulations! The deal is complete.' : "We're finishing the last steps of your sale."}</p>
            <div className="divide-y divide-ink-100 text-left mt-4 rounded-xl border border-ink-200">
              <div className="flex items-center justify-between p-3.5"><span className="text-[13.5px] font-semibold text-ink-800">Payment</span><StatusLine ok={paid} yes="Received" no="Pending" /></div>
              <div className="flex items-center justify-between p-3.5"><span className="text-[13.5px] font-semibold text-ink-800">Registration</span><StatusLine ok={registered} yes="Completed" no="Pending" /></div>
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="text-[14px] font-bold text-ink-900 mb-3">Documents</h3>
            {files.map(([label, kind, fallback]) => (
              <button type="button" key={label} onClick={() => { void openSellerFile(id, kind, fallback).catch((e) => toastError(errorMessage(e, `The ${label.toLowerCase()} is not ready yet.`), 'download')); }} className="w-full flex items-center gap-3 py-2.5 text-left hover:text-brand-600 transition">
                <div className="w-9 h-9 rounded-lg bg-brand-50 grid place-items-center shrink-0"><Icon name="file-text" size={16} color="#1A6FFF" /></div>
                <span className="flex-1 text-[13.5px] font-semibold text-ink-800">{label}</span><Icon name="download" size={16} color="#94A3B8" />
              </button>
            ))}
          </Card>
          <Button variant="outline" className="w-full" icon="plus" onClick={() => router.push('/sell')}>List Another Property</Button>
          <button type="button" onClick={() => router.push('/support')} className="w-full text-center text-[14px] font-semibold text-brand-600 hover:underline">Contact Builtglory</button>
        </div>
      </div>
    </PageWrap>
  );
}
