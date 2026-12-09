/**
 * 고누 규칙 엔진 (우물고누, 호박고누) - 클라이언트·서버 공용
 *
 * 우물고누: 큰 동그라미 안에 십자를 그리고, 동그라미의 네 호 가운데 하나를 지워 '우물'로 삼는다.
 *   말 2개씩. 선을 따라 이웃한 빈 점으로 한 칸 움직인다. 상대가 움직이지 못하게 하면 이긴다.
 *   첫 수에는 우물 옆의 말을 움직일 수 없다(바로 상대를 가두게 되므로).
 * 호박고누: 동그라미(호박) 안에 십자를 긋고, 동그라미 위·아래에 각자의 집(점 3개)을 둔다.
 *   말 3개씩 자기 집에서 출발한다. 한 번 집을 나온 말은 다시 집으로 들어갈 수 없고,
 *   상대의 집에도 들어갈 수 없다. 상대가 움직이지 못하게 하면 이긴다.
 */

export type GonuVariant = 'umul' | 'hobak';

export interface GonuBoard {
  variant: GonuVariant;
  name: string;
  width: number;
  height: number;
  points: [number, number][];
  /** 직선 연결 */
  lines: [number, number][];
  /** 동그라미 호로 연결 (그림용 정보, 이동은 lines와 같다) */
  arcs: [number, number][];
  circle: { cx: number; cy: number; r: number };
  well?: [number, number];
  homes?: [number[], number[]];
  initial: [number[], number[]];
  firstMoveBan: number[];
  maxMoves: number;
}

export const UMUL: GonuBoard = (() => {
  // 0 위, 1 오른쪽, 2 아래, 3 왼쪽, 4 가운데
  const cx = 50, cy = 50, r = 40;
  return {
    variant: 'umul',
    name: '우물고누',
    width: 100,
    height: 100,
    points: [
      [cx, cy - r],
      [cx + r, cy],
      [cx, cy + r],
      [cx - r, cy],
      [cx, cy],
    ],
    lines: [
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
    ],
    arcs: [
      [0, 1],
      [1, 2],
      [3, 0],
    ],
    circle: { cx, cy, r },
    well: [2, 3],
    initial: [
      [3, 0], // 나(먼저 두는 사람): 왼쪽(우물 옆)과 위
      [2, 1], // 상대: 아래(우물 옆)와 오른쪽
    ],
    firstMoveBan: [3, 2],
    maxMoves: 40,
  };
})();

export const HOBAK: GonuBoard = (() => {
  const cx = 50, cy = 70, r = 34;
  // 0 위, 1 오른쪽, 2 아래, 3 왼쪽, 4 가운데
  // 5,6,7 : 위쪽 집 (상대) / 8,9,10 : 아래쪽 집 (나)
  const pts: [number, number][] = [
    [cx, cy - r],
    [cx + r, cy],
    [cx, cy + r],
    [cx - r, cy],
    [cx, cy],
    [cx - 22, 18],
    [cx, 12],
    [cx + 22, 18],
    [cx - 22, 122],
    [cx, 128],
    [cx + 22, 122],
  ];
  return {
    variant: 'hobak',
    name: '호박고누',
    width: 100,
    height: 140,
    points: pts,
    lines: [
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
      [5, 6],
      [6, 7],
      [6, 0],
      [8, 9],
      [9, 10],
      [9, 2],
    ],
    arcs: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
    circle: { cx, cy, r },
    homes: [
      [8, 9, 10],
      [5, 6, 7],
    ],
    initial: [
      [8, 9, 10],
      [5, 6, 7],
    ],
    firstMoveBan: [],
    maxMoves: 60,
  };
})();

export function gonuBoard(v: GonuVariant): GonuBoard {
  return v === 'umul' ? UMUL : HOBAK;
}

export function neighbors(board: GonuBoard, p: number): number[] {
  const out: number[] = [];
  for (const [a, b] of [...board.lines, ...board.arcs]) {
    if (a === p) out.push(b);
    else if (b === p) out.push(a);
  }
  return out;
}

export interface GonuState {
  kind: 'gonu';
  variant: GonuVariant;
  players: string[]; // [0]=먼저, [1]=나중
  cells: number[]; // -1 빈칸, 0/1 주인
  turn: 0 | 1;
  moveCount: number;
  seen: Record<string, number>;
  lastMove: { from: number; to: number; by: number; seq: number } | null;
  winner: 0 | 1 | null;
  draw: boolean;
  finished: boolean;
  reason: string;
  seq: number;
}

export function createGonu(variant: GonuVariant, players: string[]): GonuState {
  const b = gonuBoard(variant);
  const cells = b.points.map(() => -1);
  b.initial[0].forEach((p) => (cells[p] = 0));
  b.initial[1].forEach((p) => (cells[p] = 1));
  const s: GonuState = {
    kind: 'gonu',
    variant,
    players,
    cells,
    turn: 0,
    moveCount: 0,
    seen: {},
    lastMove: null,
    winner: null,
    draw: false,
    finished: false,
    reason: '',
    seq: 0,
  };
  s.seen[posKey(s)] = 1;
  return s;
}

function posKey(s: GonuState) {
  return s.cells.map((c) => (c < 0 ? '_' : c)).join('') + 't' + s.turn;
}

export function isLegalMove(s: GonuState, from: number, to: number, who: 0 | 1 = s.turn): boolean {
  const b = gonuBoard(s.variant);
  if (s.finished) return false;
  if (s.cells[from] !== who || s.cells[to] !== -1) return false;
  if (!neighbors(b, from).includes(to)) return false;
  if (s.moveCount === 0 && b.firstMoveBan.includes(from)) return false;
  if (b.homes) {
    const myHome = b.homes[who];
    const theirHome = b.homes[1 - who];
    if (theirHome.includes(to)) return false;
    if (myHome.includes(to) && !myHome.includes(from)) return false;
  }
  return true;
}

export function legalMoves(s: GonuState, who: 0 | 1 = s.turn): { from: number; to: number }[] {
  const b = gonuBoard(s.variant);
  const out: { from: number; to: number }[] = [];
  s.cells.forEach((c, from) => {
    if (c !== who) return;
    for (const to of neighbors(b, from)) if (isLegalMove(s, from, to, who)) out.push({ from, to });
  });
  return out;
}

export function gonuMove(s0: GonuState, from: number, to: number): GonuState {
  if (s0.finished) throw new Error('게임이 끝났어요.');
  if (!isLegalMove(s0, from, to)) throw new Error('그곳으로는 움직일 수 없어요.');
  const s: GonuState = JSON.parse(JSON.stringify(s0));
  s.seen = { ...(s0.seen ?? {}) };
  const who = s.turn;
  s.cells[from] = -1;
  s.cells[to] = who;
  s.moveCount++;
  s.seq++;
  s.lastMove = { from, to, by: who, seq: s.seq };
  s.turn = (1 - who) as 0 | 1;
  // 상대가 움직일 수 없으면 승리
  if (legalMoves(s, s.turn).length === 0) {
    s.finished = true;
    s.winner = who;
    s.reason = '상대가 더 이상 움직일 수 없어요!';
    return s;
  }
  const key = posKey(s);
  s.seen[key] = (s.seen[key] ?? 0) + 1;
  if (s.seen[key] >= 3) {
    s.finished = true;
    s.draw = true;
    s.reason = '같은 모양이 세 번 나와서 비겼어요.';
    return s;
  }
  if (s.moveCount >= gonuBoard(s.variant).maxMoves) {
    s.finished = true;
    s.draw = true;
    s.reason = '너무 오래 겨뤄서 비겼어요.';
  }
  return s;
}

export function gonuForfeit(s0: GonuState, loser: 0 | 1, reason: string): GonuState {
  const s: GonuState = JSON.parse(JSON.stringify(s0));
  if (s.finished) return s;
  s.finished = true;
  s.winner = (1 - loser) as 0 | 1;
  s.reason = reason;
  s.seq++;
  return s;
}

export function normalizeGonu(raw: any): GonuState {
  const s = raw as GonuState;
  s.players = Object.values(s.players ?? []) as string[];
  const cells: number[] = [];
  const b = gonuBoard(s.variant);
  for (let i = 0; i < b.points.length; i++) cells.push((s.cells as any)?.[i] ?? -1);
  s.cells = cells;
  s.seen = s.seen ?? {};
  s.lastMove = s.lastMove ?? null;
  s.winner = s.winner ?? null;
  s.reason = s.reason ?? '';
  return s;
}

/* ------------------------------------------------------------------ */
/* 컴퓨터: 2수 앞을 내다보되 가끔 실수한다 (초등 3학년 눈높이) */

function evaluate(s: GonuState, me: 0 | 1): number {
  if (s.finished) {
    if (s.draw) return 0;
    return s.winner === me ? 1000 : -1000;
  }
  return legalMoves(s, me).length * 3 - legalMoves(s, (1 - me) as 0 | 1).length * 4;
}

function search(s: GonuState, depth: number, me: 0 | 1): number {
  if (depth === 0 || s.finished) return evaluate(s, me);
  const moves = legalMoves(s);
  const vals = moves.map((m) => search(gonuMove(s, m.from, m.to), depth - 1, me));
  return s.turn === me ? Math.max(...vals) : Math.min(...vals);
}

export function gonuAiChoose(s: GonuState, rand: () => number = Math.random): { from: number; to: number } | null {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  const me = s.turn;
  const scored = moves.map((m) => {
    const ns = gonuMove(s, m.from, m.to);
    return { m, v: search(ns, 2, me) + rand() * 6 };
  });
  // 이기는 수는 놓치지 않는다
  const win = scored.find((x) => x.v >= 900);
  if (win) return win.m;
  // 20% 확률로 그냥 아무 수 (지는 수만 피하기)
  if (rand() < 0.2) {
    const safe = scored.filter((x) => x.v > -900);
    if (safe.length) return safe[Math.floor(rand() * safe.length)].m;
  }
  scored.sort((a, b) => b.v - a.v);
  return scored[0].m;
}
