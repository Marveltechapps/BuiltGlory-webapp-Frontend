'use client';

import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getAccessToken } from './authStorage';
import type { SupportTicket } from '../types/misc';
import type { SellerActivity } from '../types/sellRequest';

function apiOrigin() {
  return (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5001/api/v1').replace(/\/api\/v1\/?$/, '');
}

/** One /chat socket per signed-in session, shared by every hook on the page. */
let shared: { socket: Socket; token: string; users: number } | null = null;

function openChatSocket() {
  const token = getAccessToken();
  if (!token || typeof window === 'undefined') return null;
  if (shared && shared.token !== token) {
    shared.socket.disconnect();
    shared = null;
  }
  if (!shared) {
    shared = { socket: io(`${apiOrigin()}/chat`, { auth: { token }, transports: ['websocket', 'polling'] }), token, users: 0 };
  }
  shared.users += 1;
  return shared.socket;
}

function releaseChatSocket(socket: Socket) {
  if (!shared || shared.socket !== socket) {
    socket.disconnect();
    return;
  }
  shared.users -= 1;
  if (shared.users <= 0) {
    socket.disconnect();
    shared = null;
  }
}

/** True while the realtime socket is connected, so polling can stand down. */
const socketLive = () => Boolean(shared?.socket.connected);

/** `records:changed` payload: which collections changed and which records, as `{ type, id }` refs. */
export interface RecordRef { type: string; id: string }
interface RecordsChanged { resources?: string[]; refs?: RecordRef[] }

const refMatches = (payload: RecordsChanged | undefined, refs: Array<RecordRef | null | undefined>) => {
  const wanted = refs.filter((r): r is RecordRef => Boolean(r?.id));
  return Boolean(payload?.refs?.some((r) => wanted.some((w) => w.type === r.type && w.id === String(r.id))));
};

/** Live support replies on the /chat socket. The 10s poll stays as a fallback. */
export function useSupportRealtime(ticketId: string | undefined, onTicket: (ticket: SupportTicket) => void) {
  const cb = useRef(onTicket);
  useEffect(() => { cb.current = onTicket; });
  useEffect(() => {
    if (!ticketId) return undefined;
    const socket: Socket | null = openChatSocket();
    if (!socket) return undefined;
    const apply = (payload: { ticket?: SupportTicket }) => { if (payload?.ticket) cb.current(payload.ticket); };
    const join = () => socket.emit('support:join', { ticketId });
    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('support:ticket_updated', apply);
    socket.on('support:message:new', apply);
    return () => {
      socket.emit('support:leave', { ticketId });
      socket.off('connect', join);
      socket.off('support:ticket_updated', apply);
      socket.off('support:message:new', apply);
      releaseChatSocket(socket);
    };
  }, [ticketId]);
}

/** Poll while a screen is open, but only while no realtime socket is connected. */
export function useStatusPoll(reload: () => void, active: boolean, ms = 15000) {
  const ref = useRef(reload);
  useEffect(() => { ref.current = reload; });
  useEffect(() => {
    if (!active) return undefined;
    const iv = setInterval(() => { if (!socketLive()) ref.current(); }, ms);
    return () => clearInterval(iv);
  }, [active, ms]);
}

/**
 * Refetch when the API publishes `records:changed` for this customer, and once after a reconnect
 * (events sent while offline are not replayed). With `refs`, only changes to those records count.
 */
export function useRecordRefresh(reload: () => void, refs?: Array<RecordRef | null | undefined>) {
  const ref = useRef(reload);
  const refsRef = useRef(refs);
  useEffect(() => { ref.current = reload; refsRef.current = refs; });
  useEffect(() => {
    const socket: Socket | null = openChatSocket();
    if (!socket) return undefined;
    const onRecords = (payload?: RecordsChanged) => {
      const wanted = refsRef.current;
      if (!wanted || refMatches(payload, wanted)) ref.current();
    };
    const onCatalog = () => { if (!refsRef.current) ref.current(); };
    const onReconnect = () => ref.current();
    socket.on('records:changed', onRecords);
    socket.on('catalog:changed', onCatalog);
    socket.io.on('reconnect', onReconnect);
    return () => {
      socket.off('records:changed', onRecords);
      socket.off('catalog:changed', onCatalog);
      socket.io.off('reconnect', onReconnect);
      releaseChatSocket(socket);
    };
  }, []);
}

/** Calls `onChange` when the API says this customer's own profile (e.g. KYC status) changed. */
export function useProfileRefresh(onChange: () => void, active: boolean) {
  const ref = useRef(onChange);
  useEffect(() => { ref.current = onChange; });
  useEffect(() => {
    if (!active) return undefined;
    const socket: Socket | null = openChatSocket();
    const onRecords = (payload?: { resources?: string[] }) => { if (payload?.resources?.includes('profile')) ref.current(); };
    const onVisible = () => { if (document.visibilityState === 'visible') ref.current(); };
    socket?.on('records:changed', onRecords);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      socket?.off('records:changed', onRecords);
      if (socket) releaseChatSocket(socket);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);
}

/** Refetch property catalogs when Master Sheet / admin publishes `catalog:changed`. */
export function useCatalogRefresh(reload: () => void) {
  useRecordRefresh(reload);
  useStatusPoll(reload, true, 30_000);
}

/** Live offer, payout and registration updates for one listing. */
export function useSellerRealtime(sellRequestId: string | undefined, onActivity: (activity: SellerActivity) => void) {
  const cb = useRef(onActivity);
  useEffect(() => { cb.current = onActivity; });
  useEffect(() => {
    if (!sellRequestId) return undefined;
    const socket: Socket | null = openChatSocket();
    if (!socket) return undefined;
    const join = () => socket.emit('sell:join', { sellRequestId });
    const onActivity = (payload: { activity?: SellerActivity }) => {
      if (payload?.activity) cb.current(payload.activity);
    };
    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('sell:activity_updated', onActivity);
    return () => {
      socket.off('connect', join);
      socket.off('sell:activity_updated', onActivity);
      releaseChatSocket(socket);
    };
  }, [sellRequestId]);
}
