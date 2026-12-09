/**
 * 산가지(성냥개비) 퍼즐 엔진 - 클라이언트·서버 공용
 * 막대는 정해진 자리(slot)에만 놓인다. 퍼즐은 처음 배치, 옮길 수 있는 막대 수, 목표 판정으로 이루어진다.
 */

export interface Slot {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type Goal =
  | { type: 'shape'; targets: string[][] } // 평행이동해서 같은 모양이면 정답
  | { type: 'squares'; count: number } // 작은 정사각형 개수, 남는 막대 없음
  | { type: 'triangles'; count: number } // 작은 정삼각형 개수, 남는 막대 없음
  | { type: 'equation' };

export type Lattice =
  | { kind: 'square'; w: number; h: number }
  | { kind: 'tri'; w: number; h: number }
  | { kind: 'equation'; cells: EqCell[] };

export type EqCell = 'd' | '+' | '=';

export interface PuzzleDef {
  id: string;
  level: 'easy' | 'normal' | 'hard';
  kind: 'fish' | 'triangle' | 'square' | 'shape' | 'equation';
  title: string;
  question: string;
  hint: string;
  lattice: Lattice;
  initial: string[];
  maxMoves: number;
  goal: Goal;
}

/* ------------------------------------------------------------------ */
/* 자리 만들기 */

const H = Math.sqrt(3) / 2;

export function triPoint(a: number, b: number): [number, number] {
  return [a + b * 0.5, -b * H];
}

const SEG: Record<string, [number, number, number, number]> = {
  a: [0, 0, 1, 0],
  b: [1, 0, 1, 1],
  c: [1, 1, 1, 2],
  d: [0, 2, 1, 2],
  e: [0, 1, 0, 2],
  f: [0, 0, 0, 1],
  g: [0, 1, 1, 1],
};

export function buildSlots(l: Lattice): Slot[] {
  const out: Slot[] = [];
  if (l.kind === 'square') {
    for (let j = 0; j <= l.h; j++)
      for (let i = 0; i < l.w; i++) out.push({ id: `h:${i},${j}`, x1: i, y1: j, x2: i + 1, y2: j });
    for (let j = 0; j < l.h; j++)
      for (let i = 0; i <= l.w; i++) out.push({ id: `v:${i},${j}`, x1: i, y1: j, x2: i, y2: j + 1 });
    return out;
  }
  if (l.kind === 'tri') {
    // 행 b(0..h)마다 a는 -floor(b/2) .. w - floor(b/2) 의 점 → 대략 직사각형 영역
    const pts = new Set<string>();
    const lo = (b: number) => -Math.floor(b / 2);
    for (let b = 0; b <= l.h; b++) for (let a = lo(b); a <= l.w + lo(b) - (b % 2 ? 1 : 0); a++) pts.add(`${a},${b}`);
    const has = (a: number, b: number) => pts.has(`${a},${b}`);
    for (const key of pts) {
      const [a, b] = key.split(',').map(Number);
      const add = (dir: number, a2: number, b2: number) => {
        if (!has(a2, b2)) return;
        const [x1, y1] = triPoint(a, b);
        const [x2, y2] = triPoint(a2, b2);
        out.push({ id: `t${dir}:${a},${b}`, x1, y1, x2, y2 });
      };
      add(0, a + 1, b);
      add(1, a, b + 1);
      add(2, a - 1, b + 1);
    }
    return out;
  }
  // equation
  let ox = 0;
  l.cells.forEach((c, ci) => {
    if (c === 'd') {
      for (const [k, [x1, y1, x2, y2]] of Object.entries(SEG))
        out.push({ id: `d${ci}${k}`, x1: ox + x1, y1, x2: ox + x2, y2 });
      ox += 1.7;
    } else if (c === '+') {
      out.push({ id: `p${ci}h`, x1: ox, y1: 1, x2: ox + 1, y2: 1 });
      out.push({ id: `p${ci}v`, x1: ox + 0.5, y1: 0.5, x2: ox + 0.5, y2: 1.5 });
      ox += 1.7;
    } else {
      out.push({ id: `e${ci}t`, x1: ox, y1: 0.75, x2: ox + 1, y2: 0.75 });
      out.push({ id: `e${ci}b`, x1: ox, y1: 1.25, x2: ox + 1, y2: 1.25 });
      ox += 1.7;
    }
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* 판정 */

function parseEdge(id: string): { dir: string; a: number; b: number } {
  const [dir, rest] = id.split(':');
  const [a, b] = rest.split(',').map(Number);
  return { dir, a, b };
}

export function normalizeShape(ids: Iterable<string>): string {
  const edges = [...ids].map(parseEdge);
  if (!edges.length) return '';
  const minA = Math.min(...edges.map((e) => e.a));
  const minB = Math.min(...edges.map((e) => e.b));
  return edges
    .map((e) => `${e.dir}:${e.a - minA},${e.b - minB}`)
    .sort()
    .join('|');
}

function squaresOf(set: Set<string>): { count: number; used: Set<string> } {
  const used = new Set<string>();
  let count = 0;
  for (const id of set) {
    if (!id.startsWith('h:')) continue;
    const { a: i, b: j } = parseEdge(id);
    const sides = [`h:${i},${j}`, `h:${i},${j + 1}`, `v:${i},${j}`, `v:${i + 1},${j}`];
    if (sides.every((s) => set.has(s))) {
      count++;
      sides.forEach((s) => used.add(s));
    }
  }
  return { count, used };
}

function trianglesOf(set: Set<string>): { count: number; used: Set<string> } {
  const used = new Set<string>();
  let count = 0;
  for (const id of set) {
    if (!id.startsWith('t0:')) continue;
    const { a, b } = parseEdge(id);
    // 위로 뾰족한 삼각형: (a,b),(a+1,b),(a,b+1)
    const up = [`t0:${a},${b}`, `t1:${a},${b}`, `t2:${a + 1},${b}`];
    if (up.every((s) => set.has(s))) {
      count++;
      up.forEach((s) => used.add(s));
    }
    // 아래로 뾰족한 삼각형: 윗변 (a,b)-(a+1,b), 아래 꼭짓점 (a+1,b-1)
    const down = [`t0:${a},${b}`, `t2:${a + 1},${b - 1}`, `t1:${a + 1},${b - 1}`];
    if (down.every((s) => set.has(s))) {
      count++;
      down.forEach((s) => used.add(s));
    }
  }
  return { count, used };
}

const DIGITS: Record<string, number> = {
  abcdef: 0,
  bc: 1,
  abdeg: 2,
  abcdg: 3,
  bcfg: 4,
  acdfg: 5,
  acdefg: 6,
  abc: 7,
  abcdefg: 8,
  abcdfg: 9,
};

/** 식을 읽어 '좌변 연산 우변 = 결과' 문자열로. 읽을 수 없으면 null */
export function readEquation(cells: EqCell[], set: Set<string>): string | null {
  let text = '';
  for (let ci = 0; ci < cells.length; ci++) {
    const c = cells[ci];
    if (c === 'd') {
      const segs = 'abcdefg'
        .split('')
        .filter((k) => set.has(`d${ci}${k}`))
        .join('');
      if (segs === '') {
        text += ' ';
        continue;
      }
      const d = DIGITS[segs];
      if (d === undefined) return null;
      text += String(d);
    } else if (c === '+') {
      const h = set.has(`p${ci}h`);
      const v = set.has(`p${ci}v`);
      if (h && v) text += '+';
      else if (h) text += '-';
      else return null;
    } else {
      if (!(set.has(`e${ci}t`) && set.has(`e${ci}b`))) return null;
      text += '=';
    }
  }
  return text;
}

export function evalEquation(text: string | null): boolean {
  if (!text) return false;
  // 숫자 사이의 빈칸은 허용하지 않는다. 앞쪽 빈칸만 허용.
  const m = /^ *(\d+)([+-]) *(\d+)= *(\d+)$/.exec(text);
  if (!m) return false;
  for (const n of [m[1], m[3], m[4]]) if (n.length > 1 && n[0] === '0') return false;
  const a = Number(m[1]);
  const b = Number(m[3]);
  const r = Number(m[4]);
  return (m[2] === '+' ? a + b : a - b) === r;
}

export function isSolved(p: PuzzleDef, sticks: Iterable<string>): boolean {
  const set = new Set(sticks);
  const g = p.goal;
  if (g.type === 'shape') {
    const n = normalizeShape(set);
    return g.targets.some((t) => normalizeShape(t) === n);
  }
  if (g.type === 'squares') {
    const { count, used } = squaresOf(set);
    return count === g.count && used.size === set.size;
  }
  if (g.type === 'triangles') {
    const { count, used } = trianglesOf(set);
    return count === g.count && used.size === set.size;
  }
  if (p.lattice.kind !== 'equation') return false;
  return evalEquation(readEquation(p.lattice.cells, set));
}

/** 처음 자리에서 옮겨진 막대 수 */
export function movedCount(p: PuzzleDef, sticks: Iterable<string>): number {
  const set = new Set(sticks);
  return p.initial.filter((id) => !set.has(id)).length;
}

/** 제출한 답이 규칙에 맞는지(막대 수, 자리, 옮긴 횟수) */
export function validateSubmission(p: PuzzleDef, sticks: string[]): { ok: boolean; reason?: string } {
  const slots = new Set(buildSlots(p.lattice).map((s) => s.id));
  const set = new Set(sticks);
  if (set.size !== sticks.length) return { ok: false, reason: '같은 자리에 막대가 두 개 있어요.' };
  if (set.size !== p.initial.length) return { ok: false, reason: '막대 개수가 달라요.' };
  for (const id of set) if (!slots.has(id)) return { ok: false, reason: '없는 자리예요.' };
  if (movedCount(p, set) > p.maxMoves) return { ok: false, reason: `막대는 ${p.maxMoves}개까지만 옮길 수 있어요.` };
  if (!isSolved(p, set)) return { ok: false, reason: '아직 정답이 아니에요.' };
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* 문제 만들기 도우미 */

function sq(...cells: [number, number][]): string[] {
  // 한 칸짜리 정사각형들의 변 목록(중복 제거)
  const s = new Set<string>();
  for (const [i, j] of cells) [`h:${i},${j}`, `h:${i},${j + 1}`, `v:${i},${j}`, `v:${i + 1},${j}`].forEach((x) => s.add(x));
  return [...s];
}

function eq(cells: EqCell[], text: string): string[] {
  // text 예: "6+4=4"  (cells 와 같은 길이, 숫자칸 공백은 빈칸)
  const out: string[] = [];
  const inv: Record<number, string> = {};
  for (const [k, v] of Object.entries(DIGITS)) inv[v] = k;
  cells.forEach((c, ci) => {
    const ch = text[ci];
    if (c === 'd') {
      if (ch === ' ') return;
      for (const k of inv[Number(ch)]) out.push(`d${ci}${k}`);
    } else if (c === '+') {
      out.push(`p${ci}h`);
      if (ch === '+') out.push(`p${ci}v`);
    } else {
      out.push(`e${ci}t`, `e${ci}b`);
    }
  });
  return out;
}

const up = (a: number, b: number) => [`t0:${a},${b}`, `t1:${a},${b}`, `t2:${a + 1},${b}`];
const dn = (a: number, b: number) => [`t0:${a},${b}`, `t2:${a + 1},${b - 1}`, `t1:${a + 1},${b - 1}`];
const uniq = (...xs: string[][]) => [...new Set(xs.flat())];
const outline = (...tris: string[][]) => {
  const c: Record<string, number> = {};
  tris.flat().forEach((e) => (c[e] = (c[e] ?? 0) + 1));
  return Object.keys(c).filter((k) => c[k] === 1);
};
// 물고기: 마름모 몸통(L=(a,b), R=(a+1,b)) + 꼬리
const diamond = (a: number, b: number) => [`t1:${a},${b}`, `t2:${a + 1},${b}`, `t2:${a + 1},${b - 1}`, `t1:${a + 1},${b - 1}`];
const fishRight = (a: number, b: number, eye = false) => [
  ...diamond(a, b),
  `t2:${a},${b}`,
  `t1:${a},${b - 1}`,
  ...(eye ? [`t0:${a},${b}`] : []),
];
const fishLeft = (a: number, b: number, eye = false) => [
  ...diamond(a, b),
  `t1:${a + 1},${b}`,
  `t2:${a + 2},${b - 1}`,
  ...(eye ? [`t0:${a},${b}`] : []),
];

const EQ5: EqCell[] = ['d', '+', 'd', '=', 'd'];
const TRI = { kind: 'tri' as const, w: 4, h: 2 };
const SQ3 = { kind: 'square' as const, w: 3, h: 3 };

export const PUZZLES: PuzzleDef[] = [
  // ---------------- 쉬움 ----------------
  {
    id: 'e1',
    level: 'easy',
    kind: 'fish',
    title: '물고기 돌리기',
    question: '막대 2개를 옮겨 물고기가 반대쪽(왼쪽)으로 헤엄치게 해 보세요.',
    hint: '꼬리 막대 2개를 머리 쪽으로 옮겨 보세요.',
    lattice: TRI,
    initial: fishRight(1, 1),
    maxMoves: 2,
    goal: { type: 'shape', targets: [fishLeft(1, 1)] },
  },
  {
    id: 'e2',
    level: 'easy',
    kind: 'equation',
    title: '틀린 계산 고치기',
    question: '막대 1개를 옮겨 계산식을 올바르게 고쳐 보세요.',
    hint: '4 - 1 은 얼마일까요? 답 자리의 숫자를 바꿔 보세요.',
    lattice: { kind: 'equation', cells: EQ5 },
    initial: eq(EQ5, '4+1=5').filter((x) => x !== 'p1v'),
    maxMoves: 1,
    goal: { type: 'equation' },
  },
  {
    id: 'e3',
    level: 'easy',
    kind: 'square',
    title: '정사각형 4개',
    question: '막대 1개를 옮겨 작은 정사각형 4개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '혼자 떨어져 있는 막대를 찾아 빈 곳을 채워 보세요.',
    lattice: SQ3,
    initial: [...sq([0, 0], [1, 0], [0, 1], [1, 1]).filter((x) => x !== 'v:2,1'), 'h:2,0'],
    maxMoves: 1,
    goal: { type: 'squares', count: 4 },
  },
  {
    id: 'e4',
    level: 'easy',
    kind: 'triangle',
    title: '삼각형 2개',
    question: '막대 1개를 옮겨 작은 삼각형 2개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '아래가 뚫린 삼각형이 있어요.',
    lattice: TRI,
    initial: [...up(0, 0), 't1:2,0', 't2:3,0', 't0:2,1'],
    maxMoves: 1,
    goal: { type: 'triangles', count: 2 },
  },
  {
    id: 'e5',
    level: 'easy',
    kind: 'equation',
    title: '숫자 바꾸기',
    question: '막대 1개를 옮겨 계산식을 올바르게 고쳐 보세요.',
    hint: '8에서 막대 하나를 빼면 어떤 숫자가 될까요? 6에 막대 하나를 더하면요?',
    lattice: { kind: 'equation', cells: EQ5 },
    initial: eq(EQ5, '6+2=8').filter((x) => x !== 'p1v'),
    maxMoves: 1,
    goal: { type: 'equation' },
  },
  // ---------------- 보통 ----------------
  {
    id: 'n1',
    level: 'normal',
    kind: 'fish',
    title: '눈 달린 물고기',
    question: '막대 2개를 옮겨 물고기가 반대쪽으로 헤엄치게 해 보세요.',
    hint: '몸통 가운데 막대는 그대로 두어도 돼요.',
    lattice: TRI,
    initial: fishRight(1, 1, true),
    maxMoves: 2,
    goal: { type: 'shape', targets: [fishLeft(1, 1, true)] },
  },
  {
    id: 'n2',
    level: 'normal',
    kind: 'equation',
    title: '더하기를 빼기로',
    question: '막대 1개를 옮겨 계산식을 올바르게 고쳐 보세요.',
    hint: '+ 기호의 세로 막대를 옮겨 보세요.',
    lattice: { kind: 'equation', cells: EQ5 },
    initial: eq(EQ5, '0+7=1'),
    maxMoves: 1,
    goal: { type: 'equation' },
  },
  {
    id: 'n3',
    level: 'normal',
    kind: 'square',
    title: '정사각형 5개',
    question: '막대 2개를 옮겨 작은 정사각형 5개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '맨 위 줄을 정사각형 3개로 채워 보세요.',
    lattice: SQ3,
    initial: ['h:0,0', 'h:2,0', 'v:0,0', 'v:1,0', 'v:2,0', 'v:3,0', 'h:0,1', 'h:1,1', 'h:2,1', 'v:1,1', 'v:2,1', 'h:1,2', 'h:2,2', 'v:2,2', 'v:3,2', 'h:2,3'],
    maxMoves: 2,
    goal: { type: 'squares', count: 5 },
  },
  {
    id: 'n4',
    level: 'normal',
    kind: 'triangle',
    title: '큰 삼각형 나누기',
    question: '막대 2개를 옮겨 작은 삼각형 3개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '삼각형 3개가 서로 떨어져 있어도 괜찮아요.',
    lattice: TRI,
    initial: uniq(up(1, 0), up(2, 0), up(1, 1), dn(1, 1)),
    maxMoves: 2,
    goal: { type: 'triangles', count: 3 },
  },
  {
    id: 'n5',
    level: 'normal',
    kind: 'shape',
    title: 'ㅜ 모양을 ㄱ 모양으로',
    question: '막대 2개를 옮겨 정사각형 4개가 ㄱ 모양(한 줄 3칸 + 끝에 1칸)이 되게 해 보세요.',
    hint: '가운데 아래 칸을 오른쪽 끝 아래로 옮긴다고 생각해 보세요.',
    lattice: SQ3,
    initial: sq([0, 0], [1, 0], [2, 0], [1, 1]),
    maxMoves: 2,
    goal: { type: 'shape', targets: [sq([0, 0], [1, 0], [2, 0], [0, 1]), sq([0, 0], [1, 0], [2, 0], [2, 1])] },
  },
  // ---------------- 어려움 ----------------
  {
    id: 'h1',
    level: 'hard',
    kind: 'equation',
    title: '두 번 고치기',
    question: '막대 2개를 옮겨 계산식을 올바르게 고쳐 보세요.',
    hint: '맨 앞의 1을 4로 바꿔 보세요.',
    lattice: { kind: 'equation', cells: EQ5 },
    initial: eq(EQ5, '1+7=3'),
    maxMoves: 2,
    goal: { type: 'equation' },
  },
  {
    id: 'h2',
    level: 'hard',
    kind: 'square',
    title: '정사각형 3개',
    question: '막대 3개를 옮겨 작은 정사각형 3개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '정사각형 3개가 서로 떨어져 있어야 막대가 남지 않아요.',
    lattice: SQ3,
    initial: sq([0, 0], [1, 0], [0, 1], [1, 1]),
    maxMoves: 3,
    goal: { type: 'squares', count: 3 },
  },
  {
    id: 'h3',
    level: 'hard',
    kind: 'triangle',
    title: '육각형 나누기',
    question: '막대 3개를 옮겨 작은 삼각형 4개를 만들어 보세요. 남는 막대가 없어야 해요.',
    hint: '삼각형 4개가 서로 떨어져 있어야 막대 12개를 모두 쓸 수 있어요.',
    lattice: TRI,
    initial: uniq(up(2, 1), up(1, 1), dn(1, 1), dn(2, 1), up(2, 0), dn(1, 2)),
    maxMoves: 3,
    goal: { type: 'triangles', count: 4 },
  },
  {
    id: 'h4',
    level: 'hard',
    kind: 'shape',
    title: '삼각형을 거북등으로',
    question: '막대 4개를 옮겨 큰 삼각형을 육각형(거북 등 모양)으로 바꿔 보세요.',
    hint: '삼각형의 세 꼭짓점을 잘라 낸다고 생각해 보세요.',
    lattice: TRI,
    initial: outline(up(1, 0), up(2, 0), up(1, 1), dn(1, 1)),
    maxMoves: 4,
    goal: { type: 'shape', targets: [outline(up(2, 1), up(1, 1), dn(1, 1), dn(2, 1), up(2, 0), dn(1, 2))] },
  },
  {
    id: 'h5',
    level: 'hard',
    kind: 'equation',
    title: '숫자 두 개 바꾸기',
    question: '막대 2개를 옮겨 계산식을 올바르게 고쳐 보세요.',
    hint: '0과 3을 각각 다른 숫자로 바꿔야 해요.',
    lattice: { kind: 'equation', cells: EQ5 },
    initial: eq(EQ5, '0+7=3'),
    maxMoves: 2,
    goal: { type: 'equation' },
  },
];

export function puzzleById(id: string): PuzzleDef | undefined {
  return PUZZLES.find((p) => p.id === id);
}
