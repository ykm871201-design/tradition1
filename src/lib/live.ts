/**
 * Realtime Database 구독 관리
 * - 같은 경로는 한 번만 구독한다 (중복 구독 방지, 참조 수를 세어 마지막 사용자가 떠나면 해제)
 * - 서버 시간 차이, 연결 상태, 접속 상태(onDisconnect) 처리
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { onValue, ref, onDisconnect, set, serverTimestamp, type Unsubscribe } from 'firebase/database';
import { getDb } from './firebase';

interface Entry {
  value: unknown;
  loaded: boolean;
  error: string | null;
  listeners: Set<() => void>;
  unsub: Unsubscribe | null;
  snapshot: { value: unknown; loaded: boolean; error: string | null };
  releaseTimer: ReturnType<typeof setTimeout> | null;
}

const subs = new Map<string, Entry>();

function acquire(path: string): Entry {
  let e = subs.get(path);
  if (!e) {
    const entry: Entry = {
      value: null,
      loaded: false,
      error: null,
      listeners: new Set(),
      unsub: null,
      snapshot: { value: null, loaded: false, error: null },
      releaseTimer: null,
    };
    entry.unsub = onValue(
      ref(getDb(), path),
      (snap) => {
        entry.value = snap.val();
        entry.loaded = true;
        entry.error = null;
        entry.snapshot = { value: entry.value, loaded: true, error: null };
        entry.listeners.forEach((l) => l());
      },
      (err) => {
        entry.loaded = true;
        entry.error = err.message;
        entry.snapshot = { value: null, loaded: true, error: err.message };
        entry.listeners.forEach((l) => l());
        // 권한이 없어진 구독은 버린다 (다시 구독할 수 있게)
        subs.delete(path);
      },
    );
    subs.set(path, entry);
    e = entry;
  }
  if (e.releaseTimer) {
    clearTimeout(e.releaseTimer);
    e.releaseTimer = null;
  }
  return e;
}

function release(path: string, e: Entry) {
  if (e.listeners.size > 0) return;
  // 화면 전환 중 잠깐 해제됐다 다시 구독하는 낭비를 막는다
  e.releaseTimer = setTimeout(() => {
    if (e.listeners.size === 0) {
      e.unsub?.();
      if (subs.get(path) === e) subs.delete(path);
    }
  }, 1500);
}

const EMPTY = { value: null, loaded: false, error: null };

export function useDbValue<T>(path: string | null): { value: T | null; loaded: boolean; error: string | null } {
  const snap = useSyncExternalStore(
    (cb) => {
      if (!path) return () => undefined;
      const e = acquire(path);
      e.listeners.add(cb);
      return () => {
        e.listeners.delete(cb);
        release(path, e);
      };
    },
    () => (path ? (subs.get(path)?.snapshot ?? EMPTY) : EMPTY),
  );
  return snap as { value: T | null; loaded: boolean; error: string | null };
}

/* ------------------------------------------------------------------ */
/* 서버 시간 */

let offset = 0;
let offsetStarted = false;
function startOffset() {
  if (offsetStarted) return;
  offsetStarted = true;
  onValue(ref(getDb(), '.info/serverTimeOffset'), (s) => {
    offset = Number(s.val()) || 0;
  });
}
export function serverNow() {
  return Date.now() + offset;
}
export function useServerClock(active: boolean, intervalMs = 250) {
  const [now, setNow] = useState(() => (active ? serverNow() : 0));
  useEffect(() => {
    if (!active) return;
    startOffset();
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    setNow(serverNow());
    return () => clearInterval(t);
  }, [active, intervalMs]);
  return now;
}

/* ------------------------------------------------------------------ */
/* 연결 상태 */

export function useConnected(active: boolean) {
  const { value, loaded } = useDbValue<boolean>(active ? '.info/connected' : null);
  return { connected: !!value, loaded };
}

/**
 * 방에 있는 동안 내 접속 상태를 기록한다.
 * 연결이 끊기면 서버가 onDisconnect 로 online=false 와 마지막 시각을 남긴다.
 */
export function usePresence(roomId: string | null, uid: string | null, isMember: boolean) {
  useEffect(() => {
    if (!roomId || !uid || !isMember) return;
    startOffset();
    const db = getDb();
    const presRef = ref(db, `players/${roomId}/${uid}/presence`);
    const unsub = onValue(ref(db, '.info/connected'), async (snap) => {
      if (snap.val() !== true) return;
      try {
        await onDisconnect(presRef).set({ online: false, lastSeen: serverTimestamp() });
        await set(presRef, { online: true, lastSeen: serverTimestamp() });
      } catch {
        /* 방에서 나간 뒤라면 실패할 수 있다 */
      }
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') set(presRef, { online: true, lastSeen: serverTimestamp() }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisible);
      onDisconnect(presRef).cancel().catch(() => undefined);
      set(presRef, { online: false, lastSeen: serverTimestamp() }).catch(() => undefined);
    };
  }, [roomId, uid, isMember]);
}
