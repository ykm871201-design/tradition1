/**
 * 투호 물리 (클라이언트·서버 공용, 결정론적)
 * 화면 왼쪽에서 화살을 던져 오른쪽 항아리에 넣는다. 단위는 m.
 */

export const TUHO_ARROWS = 10;
export const TUHO_TIME = 90; // 초
export const G = 9.8;
export const RELEASE = { x: 0, y: 1.0 };
export const POT = { mouthY: 0.62, halfMouth: 0.17, height: 0.62, bodyHalf: 0.3 };
export const V_MIN = 3.2;
export const V_MAX = 8.2;
export const ANGLE_MIN = 15;
export const ANGLE_MAX = 75;

/** 화살마다 항아리 거리 (모두에게 같다) */
export const POT_DISTANCES = [2.6, 2.9, 3.2, 2.8, 3.4, 3.0, 3.6, 2.7, 3.3, 3.8];

export function potDistance(arrowIndex: number): number {
  return POT_DISTANCES[arrowIndex % POT_DISTANCES.length];
}

export interface ThrowInput {
  angle: number; // 도
  power: number; // 0~1
}

export function quantize(input: ThrowInput): ThrowInput {
  const angle = Math.round(clamp(input.angle, ANGLE_MIN, ANGLE_MAX) * 10) / 10;
  const power = Math.round(clamp(input.power, 0, 1) * 1000) / 1000;
  return { angle, power };
}

export function clamp(v: number, a: number, b: number) {
  if (Number.isNaN(v)) return a; // NaN 이 판정·저장으로 퍼지지 않게
  return Math.max(a, Math.min(b, v));
}

export function launchVelocity(input: ThrowInput) {
  const v = V_MIN + (V_MAX - V_MIN) * input.power;
  const rad = (input.angle * Math.PI) / 180;
  return { vx: v * Math.cos(rad), vy: v * Math.sin(rad) };
}

export function positionAt(input: ThrowInput, t: number) {
  const { vx, vy } = launchVelocity(input);
  return { x: RELEASE.x + vx * t, y: RELEASE.y + vy * t - (G * t * t) / 2, vx, vy: vy - G * t };
}

export type ThrowOutcome = 'in' | 'rim' | 'short' | 'long';

export interface ThrowResult {
  outcome: ThrowOutcome;
  hit: boolean;
  /** 비행 종료 시각 (초) - 애니메이션용 */
  tEnd: number;
  /** 종료 위치 */
  endX: number;
  endY: number;
}

/** 화살이 항아리 입구 높이로 내려오는 순간의 위치로 판정 */
export function simulateThrow(raw: ThrowInput, arrowIndex: number): ThrowResult {
  const input = quantize(raw);
  const D = potDistance(arrowIndex);
  const { vx, vy } = launchVelocity(input);
  // y(t) = mouthY 를 푼다 (내려오는 쪽 근)
  const a = -G / 2;
  const b = vy;
  const c = RELEASE.y - POT.mouthY;
  const disc = b * b - 4 * a * c;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  const x = RELEASE.x + vx * t;
  const dx = x - D;
  if (Math.abs(dx) <= POT.halfMouth) {
    return { outcome: 'in', hit: true, tEnd: t + 0.12, endX: D, endY: POT.mouthY - 0.25 };
  }
  if (Math.abs(dx) <= POT.halfMouth + 0.06) {
    return { outcome: 'rim', hit: false, tEnd: t, endX: x, endY: POT.mouthY };
  }
  // 바닥(0)에 떨어지는 시각
  const cg = RELEASE.y;
  const tg = (-b - Math.sqrt(b * b - 4 * a * cg)) / (2 * a);
  const xg = RELEASE.x + vx * tg;
  // 항아리 몸통에 부딪히면 그 앞에서 멈춘다
  if (dx < 0 && xg > D - POT.bodyHalf) {
    const tHit = (D - POT.bodyHalf - RELEASE.x) / vx;
    const pos = positionAt(input, tHit);
    return { outcome: 'short', hit: false, tEnd: tHit, endX: pos.x, endY: Math.max(0, pos.y) };
  }
  return { outcome: dx < 0 ? 'short' : 'long', hit: false, tEnd: tg, endX: xg, endY: 0 };
}

export interface TuhoPlayerState {
  thrown: number;
  score: number;
  last: { index: number; angle: number; power: number; hit: boolean; outcome: ThrowOutcome } | null;
  doneAt: number | null;
}

export interface TuhoState {
  kind: 'tuho';
  players: string[];
  startAt: number; // 서버 시각(ms) - 이 시각부터 던질 수 있다
  endAt: number; // 서버 시각(ms)
  per: Record<string, TuhoPlayerState>;
  finished: boolean;
  seq: number;
}

export function createTuho(players: string[], now: number, seconds = TUHO_TIME): TuhoState {
  const startAt = now + 3500; // 3초 준비
  const per: Record<string, TuhoPlayerState> = {};
  players.forEach((p) => (per[p] = { thrown: 0, score: 0, last: null, doneAt: null }));
  return { kind: 'tuho', players, startAt, endAt: startAt + seconds * 1000, per, finished: false, seq: 0 };
}

export const TIME_GRACE_MS = 1500;

export function tuhoThrow(s0: TuhoState, uid: string, index: number, input: ThrowInput, now: number): TuhoState {
  if (s0.finished) throw new Error('게임이 끝났어요.');
  const me = s0.per[uid];
  if (!me) throw new Error('이 게임의 참가자가 아니에요.');
  if (now < s0.startAt - 300) throw new Error('아직 시작하지 않았어요.');
  if (now > s0.endAt + TIME_GRACE_MS) throw new Error('시간이 끝났어요.');
  if (me.thrown >= TUHO_ARROWS) throw new Error('화살을 모두 던졌어요.');
  if (!Number.isInteger(index)) throw new Error('화살 번호가 올바르지 않아요.');
  if (!Number.isFinite(input?.angle) || !Number.isFinite(input?.power)) throw new Error('던지기 값이 올바르지 않아요.');
  if (index !== me.thrown) throw new Error('이미 처리된 화살이에요.');
  const q = quantize(input);
  const r = simulateThrow(q, index);
  const s: TuhoState = JSON.parse(JSON.stringify(s0));
  const p = s.per[uid];
  p.thrown++;
  if (r.hit) p.score++;
  p.last = { index, angle: q.angle, power: q.power, hit: r.hit, outcome: r.outcome };
  if (p.thrown >= TUHO_ARROWS) p.doneAt = now;
  s.seq++;
  if (s.players.every((id) => (s.per[id]?.thrown ?? 0) >= TUHO_ARROWS)) s.finished = true;
  return s;
}

export function tuhoTimeUp(s0: TuhoState, now: number): TuhoState {
  if (s0.finished) return s0;
  if (now < s0.endAt) throw new Error('아직 시간이 남았어요.');
  const s: TuhoState = JSON.parse(JSON.stringify(s0));
  s.finished = true;
  s.seq++;
  return s;
}

export function tuhoRemovePlayer(s0: TuhoState, uid: string): TuhoState {
  const s: TuhoState = JSON.parse(JSON.stringify(s0));
  s.players = s.players.filter((p) => p !== uid);
  delete s.per[uid];
  s.seq++;
  if (s.players.length === 0 || s.players.every((id) => s.per[id].thrown >= TUHO_ARROWS)) s.finished = true;
  return s;
}

export function normalizeTuho(raw: any): TuhoState {
  const s = raw as TuhoState;
  s.players = Object.values(s.players ?? []) as string[];
  s.per = s.per ?? {};
  for (const id of s.players) {
    s.per[id] = s.per[id] ?? { thrown: 0, score: 0, last: null, doneAt: null };
    s.per[id].last = s.per[id].last ?? null;
    s.per[id].doneAt = s.per[id].doneAt ?? null;
  }
  return s;
}

/** 순위 (동점은 공동 순위) */
export function rankByScore<T extends { score: number }>(rows: T[]): (T & { rank: number })[] {
  const sorted = rows.slice().sort((a, b) => b.score - a.score);
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((x) => x.score === r.score) + 1 }));
}
