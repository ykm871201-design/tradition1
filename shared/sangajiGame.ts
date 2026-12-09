/** 산가지 실시간 퍼즐 속도 대결 상태 */
import { PUZZLES, puzzleById, validateSubmission } from './sangaji.js';
import { shuffle } from './random.js';

export const SANGAJI_BATTLE_COUNT = 3;
export const SANGAJI_TIME = 180; // 초

export interface SangajiPlayerState {
  index: number; // 지금 풀고 있는 문제 번호 (0부터)
  solved: number;
  totalMs: number; // 맞힌 문제를 푸는 데 걸린 시간 합
  puzzleStartAt: number;
  marks: string; // 문제별 결과 'o'(정답) 'x'(넘김)
  doneAt: number | null;
}

export interface SangajiState {
  kind: 'sangaji';
  players: string[];
  puzzleIds: string[];
  startAt: number;
  endAt: number;
  per: Record<string, SangajiPlayerState>;
  finished: boolean;
  seq: number;
}

/** 쉬움·보통·어려움 순서로 한 문제씩 (모두에게 같은 문제, 같은 순서) */
export function pickBattlePuzzles(rand: () => number, count = SANGAJI_BATTLE_COUNT): string[] {
  const levels: ('easy' | 'normal' | 'hard')[] = ['easy', 'normal', 'hard'];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const lv = levels[Math.min(i, 2)];
    const pool = shuffle(PUZZLES.filter((p) => p.level === lv && !out.includes(p.id)), rand);
    out.push(pool[0].id);
  }
  return out;
}

export function createSangaji(players: string[], now: number, puzzleIds: string[], seconds = SANGAJI_TIME): SangajiState {
  const startAt = now + 3500;
  const per: Record<string, SangajiPlayerState> = {};
  players.forEach((p) => (per[p] = { index: 0, solved: 0, totalMs: 0, puzzleStartAt: startAt, marks: '', doneAt: null }));
  return { kind: 'sangaji', players, puzzleIds, startAt, endAt: startAt + seconds * 1000, per, finished: false, seq: 0 };
}

function checkPlayable(s: SangajiState, uid: string, index: number, now: number) {
  if (s.finished) throw new Error('게임이 끝났어요.');
  const me = s.per[uid];
  if (!me) throw new Error('이 게임의 참가자가 아니에요.');
  if (now < s.startAt - 300) throw new Error('아직 시작하지 않았어요.');
  if (now > s.endAt + 1500) throw new Error('시간이 끝났어요.');
  if (me.index >= s.puzzleIds.length) throw new Error('모든 문제를 풀었어요.');
  if (index !== me.index) throw new Error('이미 처리된 문제예요.');
}

function afterProgress(s: SangajiState, uid: string, now: number) {
  const p = s.per[uid];
  p.index++;
  p.puzzleStartAt = now;
  if (p.index >= s.puzzleIds.length) p.doneAt = now;
  s.seq++;
  if (s.players.every((id) => s.per[id].index >= s.puzzleIds.length)) s.finished = true;
}

export function sangajiSubmit(s0: SangajiState, uid: string, index: number, sticks: string[], now: number): SangajiState {
  checkPlayable(s0, uid, index, now);
  const p = puzzleById(s0.puzzleIds[index]);
  if (!p) throw new Error('문제를 찾을 수 없어요.');
  const v = validateSubmission(p, sticks);
  if (!v.ok) throw new Error(v.reason ?? '아직 정답이 아니에요.');
  const s: SangajiState = JSON.parse(JSON.stringify(s0));
  const me = s.per[uid];
  me.solved++;
  me.totalMs += Math.max(0, now - Math.max(me.puzzleStartAt, s.startAt));
  me.marks += 'o';
  afterProgress(s, uid, now);
  return s;
}

export function sangajiSkip(s0: SangajiState, uid: string, index: number, now: number): SangajiState {
  checkPlayable(s0, uid, index, now);
  const s: SangajiState = JSON.parse(JSON.stringify(s0));
  s.per[uid].marks += 'x';
  afterProgress(s, uid, now);
  return s;
}

export function sangajiTimeUp(s0: SangajiState, now: number): SangajiState {
  if (s0.finished) return s0;
  if (now < s0.endAt) throw new Error('아직 시간이 남았어요.');
  const s: SangajiState = JSON.parse(JSON.stringify(s0));
  s.finished = true;
  s.seq++;
  return s;
}

export function sangajiRemovePlayer(s0: SangajiState, uid: string): SangajiState {
  const s: SangajiState = JSON.parse(JSON.stringify(s0));
  s.players = s.players.filter((p) => p !== uid);
  delete s.per[uid];
  s.seq++;
  if (s.players.length === 0 || s.players.every((id) => s.per[id].index >= s.puzzleIds.length)) s.finished = true;
  return s;
}

export function normalizeSangaji(raw: any): SangajiState {
  const s = raw as SangajiState;
  s.players = Object.values(s.players ?? []) as string[];
  s.puzzleIds = Object.values(s.puzzleIds ?? []) as string[];
  s.per = s.per ?? {};
  for (const id of s.players) {
    const p = s.per[id] ?? ({} as SangajiPlayerState);
    p.marks = p.marks ?? '';
    p.doneAt = p.doneAt ?? null;
    s.per[id] = p;
  }
  return s;
}

/** 정답 수 많은 순, 같으면 걸린 시간 짧은 순 */
export function rankSangaji<T extends { solved: number; totalMs: number }>(rows: T[]): (T & { rank: number })[] {
  const cmp = (a: T, b: T) => b.solved - a.solved || a.totalMs - b.totalMs;
  const sorted = rows.slice().sort(cmp);
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((x) => cmp(x, r) === 0) + 1 }));
}
