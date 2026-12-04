'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { Pill, Tag, type Tone } from '../ui/Tag';
import { Button } from '../ui/Button';
import { Card, Empty } from '../ui/Card';
import { Modal } from '../ui/Modal';
import { PageWrap, SectionHead } from '../ui/PageWrap';
import { ThumbFill } from '../ui/Photo';
import { ErrorState, Loading } from '../ui/StateViews';
import { useMySellRequests } from '../../hooks/useSellRequests';
import { useRecordRefresh, useStatusPoll } from '../../lib/realtime';
import { useToast } from '../../context/ToastContext';
import { withdrawSellRequest } from '../../services/sellRequestService';
import { errorMessage } from '../../services/api';
import { typeLabel } from '../../lib/catalog';
import { daysBetween, listingChips } from '../../lib/listing';
import { formatINR, mediumDate } from '../../lib/format';
import { LISTING_STEPS, isDiscardedDraft, listingGroup, listingStepIndex } from '../../lib/pipelines';
import type { SellRequest } from '../../types/sellRequest';

const TABS = ['All', 'In progress', 'Sold'] as const;
type Tab = (typeof TABS)[number];

/** Where a sell request stands, in the design's words. `closed` covers rejected / withdrawn requests, which the design has no tag for. */
type Stage = 'review' | 'verified' | 'offer' | 'sold' | 'closed';
const stageOf = (r: SellRequest): Stage => {
  if (r.status === 'sold') return 'sold';
  if (r.status === 'negotiating') return 'offer';
  if (r.status === 'active' || r.status === 'approved' || r.status === 'accepted') return 'verified';
  if (r.status === 'rejected' || r.status === 'paused') return 'closed';
  return 'review';
};
const META: Record<Stage, [label: string, tone: Tone, icon: string]> = {
  review: ['In review', 'amber', 'loader'],
  verified: ['Verified · offer on the way', 'brand', 'badge-check'],
  offer: ['Offer received', 'green', 'hand-coins'],
  sold: ['Sold to Builtglory', 'ink', 'circle-check'],
  closed: ['Closed', 'rose', 'circle-x'],
};
/** Links from the Sell wizard pass `?tab=` (older names included): Sold opens Sold, anything else but All opens In progress. */
const initialTab = (tab?: string): Tab => (tab === 'Sold' ? 'Sold' : tab && tab !== 'All' ? 'In progress' : 'All');
const when = (r: SellRequest) => Date.parse(r.submittedAt || r.createdAt || '') || 0;

/** Sell History: drafts not yet submitted, then every sell request with its stage (GET /me/sell-requests). */
export function ListingsList({ tab }: { tab?: string }) {
  const router = useRouter();
  const { toast, toastError } = useToast();
  const [filter, setFilter] = useState<Tab>(initialTab(tab));
  const [delId, setDelId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { data, loading, error, reload } = useMySellRequests(true);
  useRecordRefresh(reload);
  useStatusPoll(reload, true, 20000);

  const items = (data?.items ?? []).filter((r) => !isDiscardedDraft(r));
  const drafts = items.filter((r) => listingGroup(r) === 'draft');
  const all = items.filter((r) => listingGroup(r) !== 'draft').sort((x, y) => when(y) - when(x));
  const soldN = all.filter((r) => r.status === 'sold').length;
  const counts: Record<Tab, number> = { All: all.length, 'In progress': all.length - soldN, Sold: soldN };
  const rows = all.filter((r) => filter === 'All' || (filter === 'Sold' ? r.status === 'sold' : r.status !== 'sold'));
  const open = (r: SellRequest) => router.push(r.status === 'sold' ? `/listings/${r._id}/sold` : `/listings/${r._id}`);
  const delDraft = drafts.find((d) => d._id === delId);

  const deleteDraft = async () => {
    if (!delId) return;
    setDeleting(true);
    try {
      await withdrawSellRequest(delId);
      setDelId(null);
      toast('Draft deleted', 'trash-2');
      reload();
    } catch (e) {
      toastError(errorMessage(e, 'Could not delete this draft.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageWrap className="!max-w-[1100px]">
      <SectionHead title="Sell History" sub={`${all.length} sell ${all.length === 1 ? 'request' : 'requests'} · ${soldN} sold to Builtglory`} action={<Button icon="plus" onClick={() => router.push('/sell')}>Sell a property</Button>} />

      {loading && !data ? <Loading label="Loading your sell requests" />
        : error ? <ErrorState message={error} onRetry={reload} />
        : (
          <>
            {drafts.length > 0 && (
              <div className="mb-6">
                <div className="text-[13px] font-bold text-ink-900 mb-2.5">Not submitted yet</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {drafts.map((d) => {
                    const step = Math.min(5, Math.max(0, (d.draftStep ?? 1) - 1));
                    const label = typeLabel(d.propertyType);
                    const title = d.propertyTitle || `Untitled ${label}`;
                    return (
                      <div key={d._id} className="rounded-xl border border-dashed border-ink-300 bg-ink-50 p-3.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-white border border-ink-200 grid place-items-center shrink-0"><Icon name="file-text" size={18} color="#64748B" /></div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-bold text-ink-900 truncate">{title}</div>
                          <div className="text-[12px] text-ink-500">{label} · Step {step + 1} of 6 · edited {mediumDate(d.updatedAt || d.createdAt) || '—'}</div>
                        </div>
                        <Button size="sm" onClick={() => router.push(`/sell?draft=${d._id}`)}>Continue</Button>
                        <button type="button" onClick={() => setDelId(d._id)} aria-label={`Delete ${title}`} className="w-9 h-9 rounded-lg grid place-items-center hover:bg-rose-50 transition shrink-0"><Icon name="trash-2" size={16} color="#E11D48" /></button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 mb-5">{TABS.map((t) => <Pill key={t} active={filter === t} onClick={() => setFilter(t)}>{t} ({counts[t]})</Pill>)}</div>
            <div className="space-y-3.5">
              {rows.map((r) => {
                const st = stageOf(r);
                const [label, tone, ic] = r.status === 'rejected' ? ['Rejected', 'rose', 'circle-x'] as const : r.status === 'paused' ? ['Withdrawn', 'ink', 'circle-x'] as const : META[st];
                const stepIdx = Math.min(listingStepIndex(r), LISTING_STEPS.length - 1);
                const price = r.askingPrice ? formatINR(r.askingPrice) : '—';
                const place = [r.address?.locality, r.address?.city].filter(Boolean).join(', ');
                const requested = mediumDate(r.submittedAt || r.createdAt);
                const days = daysBetween(r.submittedAt || r.createdAt, r.sale?.saleDate);
                const chips = listingChips(r).slice(0, 3);
                return (
                  <Card key={r._id} onClick={() => open(r)} className="p-4 flex items-start gap-4 cursor-pointer hover:shadow-md hover:border-brand-300 transition">
                    <div className="w-24 h-24 rounded-xl shrink-0 relative overflow-hidden group bg-ink-200 grid place-items-center">
                      {!r.photos?.[0] && <Icon name="home" size={26} color="#94A3B8" />}
                      <ThumbFill src={r.photos?.[0]} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><h3 className="text-[15px] font-bold text-ink-900 truncate">{r.propertyTitle || 'Untitled listing'}</h3><Tag tone={tone} icon={ic}>{label}</Tag></div>
                      <div className="text-[13px] text-ink-500 flex items-center gap-1 mt-0.5"><Icon name="map-pin" size={13} />{[place || '—', requested && `Requested ${requested}`].filter(Boolean).join(' · ')}</div>
                      {chips.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">{chips.map((c) => <span key={c} className="text-[11.5px] font-semibold text-ink-600 bg-ink-100 rounded-md px-2 py-0.5">{c}</span>)}</div>}
                      {st === 'review' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
                          <div className="flex items-center gap-2"><div className="w-28 h-1.5 rounded-full bg-ink-100 overflow-hidden"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.round(((stepIdx + 1) / LISTING_STEPS.length) * 100)}%` }}></div></div><span className="font-semibold text-amber-700">{LISTING_STEPS[stepIdx]?.t} · Step {stepIdx + 1} of {LISTING_STEPS.length}</span></div>
                          <span className="text-ink-500">Your price <b className="text-ink-900">{price}</b></span>
                          {r.status === 'changes_requested' && <span className="font-semibold text-amber-800">Changes requested</span>}
                        </div>
                      )}
                      {st === 'verified' && <div className="mt-2.5 text-[12.5px] text-ink-500">Your price <b className="text-ink-900">{price}</b> · Builtglory&apos;s offer arrives within 48 hours</div>}
                      {st === 'offer' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px]">
                          <span className="text-ink-500">Your price <b className="text-ink-900">{price}</b></span>
                          <span className="font-semibold text-emerald-700">Builtglory has sent you an offer</span>
                          <span onClick={(ev) => ev.stopPropagation()}><Button size="sm" onClick={() => router.push(`/listings/${r._id}/offer`)}>View offer</Button></span>
                        </div>
                      )}
                      {st === 'sold' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                          <span className="text-ink-500">Sold for <b className="text-[14px] font-extrabold text-ink-900">{r.sale?.salePrice ? formatINR(r.sale.salePrice) : price}</b>{r.sale?.saleDate && <> on <b className="text-ink-800">{mediumDate(r.sale.saleDate)}</b></>}</span>
                          {days && <span className="text-ink-500">{days} days from request</span>}
                        </div>
                      )}
                      {st === 'closed' && r.rejectionReason && <div className="mt-2.5 text-[12.5px] text-ink-500">{r.rejectionReason}</div>}
                    </div>
                    <Icon name="chevron-right" size={18} color="#94A3B8" className="self-center shrink-0" />
                  </Card>
                );
              })}
              {rows.length === 0 && <Empty icon="history" title="Nothing here yet" sub="Properties you send to Builtglory appear here with their status." action={<Button icon="plus" onClick={() => router.push('/sell')}>Sell a property</Button>} />}
            </div>
          </>
        )}

      <Modal open={!!delId} onClose={() => !deleting && setDelId(null)} maxW={400}>
        <div className="p-6 text-center">
          <div className="w-16 h-16 rounded-full bg-rose-50 grid place-items-center mx-auto"><Icon name="trash-2" size={28} color="#E11D48" /></div>
          <h3 className="text-[18px] font-extrabold text-ink-900 mt-4">Delete this draft?</h3>
          <p className="text-[13.5px] text-ink-500 mt-1.5">{delDraft?.propertyTitle ? `“${delDraft.propertyTitle}” and the details you've entered will be lost.` : "The details you've entered will be lost."}</p>
          <button type="button" disabled={deleting} onClick={() => void deleteDraft()} className="w-full h-12 rounded-xl bg-rose-600 text-white font-bold text-[14.5px] mt-5 hover:bg-rose-700 transition disabled:opacity-60">{deleting ? 'Deleting…' : 'Delete Draft'}</button>
          <button type="button" disabled={deleting} onClick={() => setDelId(null)} className="w-full h-12 rounded-xl bg-ink-50 text-ink-700 font-semibold text-[14px] mt-2.5 hover:bg-ink-100 transition">Keep</button>
        </div>
      </Modal>
    </PageWrap>
  );
}
