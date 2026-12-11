'use client';

import { useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Tag, type Tone } from '../ui/Tag';
import { FormError } from '../ui/FormFields';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useRecordRefresh } from '../../lib/realtime';
import { listCustomerRequests, submitCustomerRequest, type CustomerRequest, type CustomerRequestAnswer, type CustomerRequestEntityType, type CustomerRequestItem } from '../../services/customerRequestService';
import { uploadDocument } from '../../services/documentService';
import { errorMessage } from '../../services/api';
import { fileError } from '../../lib/files';
import { dateTime } from '../../lib/format';

const STATUS: Record<string, [string, Tone]> = {
  pending: ['Action needed', 'amber'],
  rejected: ['Resubmit', 'rose'],
  submitted: ['In review', 'brand'],
  verified: ['Verified', 'green'],
};
const statusOf = (s: string) => STATUS[s] ?? STATUS.submitted!;

interface Draft { value: string; documentIds: string[]; files: string[] }
const EMPTY: Draft = { value: '', documentIds: [], files: [] };
const editable = (item: CustomerRequestItem) => item.status === 'pending' || item.status === 'rejected';
const isFileKind = (item: CustomerRequestItem) => item.kind === 'document' || item.kind === 'media';
const inp = 'w-full h-11 px-3.5 bg-white border border-ink-200 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 text-[14px] text-ink-900';

/**
 * Details and documents Builtglory asked for on this deal or listing (raised from the Dashboard).
 * Renders nothing until there is a request, so customers only see what was actually asked for.
 */
export function CustomerRequestsPanel({ entityType, entityId }: { entityType: CustomerRequestEntityType; entityId: string }) {
  const q = useApiQuery((signal) => listCustomerRequests(entityType, entityId, signal), [entityType, entityId], Boolean(entityId));
  useRecordRefresh(q.reload, [{ type: entityType, id: entityId }]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<{ r: CustomerRequest; item: CustomerRequestItem } | null>(null);

  const requests = q.data ?? [];
  if (!requests.length) return null;

  const keyOf = (r: CustomerRequest, item: CustomerRequestItem) => `${r._id}:${item.key}`;
  const draftOf = (r: CustomerRequest, item: CustomerRequestItem) => drafts[keyOf(r, item)] ?? EMPTY;
  const patch = (r: CustomerRequest, item: CustomerRequestItem, next: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [keyOf(r, item)]: { ...(d[keyOf(r, item)] ?? EMPTY), ...next } }));

  const pick = (r: CustomerRequest, item: CustomerRequestItem) => {
    target.current = { r, item };
    if (fileRef.current) {
      fileRef.current.accept = item.kind === 'media' ? 'image/jpeg,image/png,image/webp,video/mp4' : 'application/pdf,image/jpeg,image/png';
      fileRef.current.multiple = item.kind === 'media';
      fileRef.current.click();
    }
  };

  const upload = async (files: File[]) => {
    const t = target.current;
    if (!t || !files.length) return;
    const kind = t.item.kind === 'media' ? 'media' : 'document';
    const bad = files.map((f) => [f.name, fileError(f, kind)] as const).find(([, m]) => m);
    if (bad) { setErr(`${bad[0]}: ${bad[1]}`); return; }
    setBusy(keyOf(t.r, t.item));
    setErr(null);
    try {
      const purpose = (t.item.documentPurpose || (t.item.kind === 'media' ? 'property_media' : 'deal_document')) as 'property_media' | 'deal_document';
      const saved = [];
      for (const f of files) saved.push(await uploadDocument(f, entityType, entityId, purpose, t.item.key));
      const cur = draftOf(t.r, t.item);
      patch(t.r, t.item, { documentIds: [...cur.documentIds, ...saved.map((d) => d._id)].slice(0, 10), files: [...cur.files, ...files.map((f) => f.name)].slice(0, 10) });
    } catch (e) {
      setErr(errorMessage(e, 'Could not upload that file.'));
    } finally {
      setBusy(null);
    }
  };

  const submit = async (r: CustomerRequest) => {
    const answers: CustomerRequestAnswer[] = [];
    for (const item of r.items.filter(editable)) {
      const d = draftOf(r, item);
      if (isFileKind(item)) { if (d.documentIds.length) answers.push({ key: item.key, documentIds: d.documentIds }); }
      else if (d.value.trim()) answers.push({ key: item.key, value: item.kind === 'number' ? Number(d.value) : d.value.trim() });
    }
    const missing = r.items.filter((item) => editable(item) && item.required && !answers.some((a) => a.key === item.key));
    if (missing.length) { setErr(`Fill in: ${missing.map((item) => item.label).join(', ')}`); return; }
    if (!answers.length) return;
    setBusy(r._id);
    setErr(null);
    try {
      const updated = await submitCustomerRequest(r._id, answers);
      q.setData(requests.map((x) => (x._id === updated._id ? updated : x)));
      setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${r._id}:`))));
    } catch (e) {
      setErr(errorMessage(e, 'Could not send your answers.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-5 mt-6">
      <input ref={fileRef} type="file" hidden onChange={(ev) => { const files = Array.from(ev.target.files ?? []); ev.target.value = ''; void upload(files); }} />
      <div className="flex items-center gap-2"><Icon name="inbox" size={18} color="#1A6FFF" /><h3 className="text-[16px] font-bold text-ink-900">Requests from Builtglory</h3></div>
      <div className="space-y-4 mt-4">
        {requests.map((r) => {
          const open = r.items.some(editable);
          const [label, tone] = statusOf(r.status);
          return (
            <div key={r._id} className="rounded-2xl border border-ink-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><div className="text-[14.5px] font-bold text-ink-900">{r.title}</div>{r.message && <p className="text-[13px] text-ink-600 mt-0.5">{r.message}</p>}<div className="text-[11.5px] text-ink-400 mt-1">{r.referenceId}{r.createdAt ? ` · ${dateTime(r.createdAt)}` : ''}</div></div>
                <Tag tone={tone}>{label}</Tag>
              </div>
              <div className="divide-y divide-ink-100 mt-3">
                {r.items.map((item) => {
                  const d = draftOf(r, item);
                  const [itemLabel, itemTone] = statusOf(item.status);
                  return (
                    <div key={item.key} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-3"><span className="text-[13.5px] font-semibold text-ink-900">{item.label}{item.required ? '' : ' (optional)'}</span><Tag tone={itemTone}>{itemLabel}</Tag></div>
                      {item.helpText && <div className="text-[12px] text-ink-500">{item.helpText}</div>}
                      {item.status === 'rejected' && item.reviewNote && <div className="text-[12.5px] font-medium text-rose-600">{item.reviewNote}</div>}
                      {editable(item) ? (isFileKind(item) ? (
                        <div className="space-y-1.5">
                          {d.files.map((name) => <div key={name} className="flex items-center gap-1.5 text-[12.5px] text-ink-700"><Icon name="paperclip" size={13} color="#64748B" />{name}</div>)}
                          <Button variant="outline" size="sm" icon="upload" loading={busy === keyOf(r, item)} onClick={() => pick(r, item)}>{item.kind === 'media' ? 'Add photos or video' : 'Upload file'}</Button>
                        </div>
                      ) : (
                        <input aria-label={item.label} className={inp} type={item.kind === 'date' ? 'date' : 'text'} inputMode={item.kind === 'number' ? 'decimal' : undefined} maxLength={2000}
                          value={d.value} onChange={(ev) => patch(r, item, { value: item.kind === 'number' ? ev.target.value.replace(/[^\d.]/g, '') : ev.target.value })} placeholder="Your answer" />
                      )) : item.value ? <div className="text-[13px] text-ink-700">{item.value}</div>
                        : item.documentIds.length ? <div className="text-[12.5px] text-ink-500">{item.documentIds.length} file{item.documentIds.length > 1 ? 's' : ''} sent</div> : null}
                    </div>
                  );
                })}
              </div>
              {open && <Button className="w-full mt-2" loading={busy === r._id} disabled={busy !== null} onClick={() => void submit(r)}>Send to Builtglory</Button>}
            </div>
          );
        })}
      </div>
      <FormError message={err} />
    </Card>
  );
}
