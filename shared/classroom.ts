/**
 * 선생님 수업 방(교실): 학생들이 QR로 들어오면 선생님이 모둠을 랜덤으로 짓고 한꺼번에 시작한다.
 * 각 모둠은 보통 대전방(rooms)으로 만들어져 같은 서버 판정을 그대로 쓴다.
 */
import { shuffle } from './random.js';
import { GAME_META, type GameId, type Presence, type ResultRow, type RoomSettings } from './rooms.js';

export type ClassStatus = 'gathering' | 'grouped' | 'playing';

export interface GroupMember {
  uid: string;
  name: string;
  avatar: number;
}

export interface ClassGroup {
  members: GroupMember[];
  team?: boolean; // 윷놀이 2대2 팀전 모둠
  solo?: boolean; // 혼자 남은 학생: 컴퓨터와 연습
  roomId?: string;
  status?: 'ready' | 'playing' | 'finished';
  title?: string;
  rows?: ResultRow[];
}

export interface ClassInfo {
  code: string;
  game: GameId;
  teacherUid: string;
  status: ClassStatus;
  groupSize: number;
  settings: RoomSettings;
  round: number;
  groups?: ClassGroup[];
  createdAt: number;
  updatedAt: number;
}

export interface ClassAssign {
  round: number;
  group: number;
  roomId?: string;
  solo?: boolean;
}

export interface ClassMember {
  name: string;
  avatar: number;
  joinedAt: number;
  presence?: Presence;
  assign?: ClassAssign | null;
}

export const CLASS_MAX_MEMBERS = 40;

/**
 * Firebase 는 빈 객체·빈 배열을 저장하지 않으므로 읽은 값의 모양을 맞춘다.
 * (투호·산가지의 빈 settings, 학생이 모두 빠진 모둠의 members 가 사라진다)
 */
export function normalizeClass(raw: any): ClassInfo {
  const c = { ...raw, settings: raw?.settings ?? {} } as ClassInfo;
  if (raw?.groups) {
    // 모둠 번호(room.classGroup)가 바뀌지 않도록 순서와 개수는 그대로 둔다
    c.groups = (Object.values(raw.groups) as any[]).map((g) => ({ ...(g ?? {}), members: Object.values(g?.members ?? {}) as GroupMember[] }));
  } else {
    delete c.groups;
  }
  return c;
}

/** 모둠 인원으로 고를 수 있는 범위 */
export function groupSizeRange(game: GameId): [number, number] {
  return [GAME_META[game].min, GAME_META[game].max];
}

export function defaultGroupSize(game: GameId): number {
  return game === 'tuho' || game === 'sangaji' ? 4 : 2;
}

/**
 * 학생들을 랜덤으로 섞어 모둠을 만든다.
 * - 모둠 크기가 최대 인원을 넘지 않게, 되도록 고르게 나눈다.
 * - 2명이 안 되는 모둠(고누에서 홀수일 때 1명)은 컴퓨터와 연습(solo)으로 표시한다.
 * - 윷놀이 팀전은 4명씩 팀전, 남는 2~3명(또는 5명→3+2)은 개인전 모둠으로 만든다.
 */
export function makeGroups(
  uids: string[],
  game: GameId,
  groupSize: number,
  team: boolean,
  rand: () => number,
): { members: string[]; team?: boolean; solo?: boolean }[] {
  const list = shuffle([...uids], rand);
  const n = list.length;
  if (n === 0) return [];
  const sizes: { size: number; team?: boolean }[] = [];
  if (game === 'yut' && team) {
    let k = Math.floor(n / 4);
    let r = n % 4;
    if (r === 1 && k >= 1) {
      k -= 1;
      r += 4;
    }
    for (let i = 0; i < k; i++) sizes.push({ size: 4, team: true });
    if (r === 5) sizes.push({ size: 3 }, { size: 2 });
    else if (r > 0) sizes.push({ size: r });
  } else {
    const [min, max] = groupSizeRange(game);
    const g = Math.max(min, Math.min(max, Math.round(groupSize) || min));
    let k = Math.max(1, Math.floor(n / g));
    while (Math.ceil(n / k) > max) k++;
    const base = Math.floor(n / k);
    const extra = n % k;
    for (let i = 0; i < k; i++) sizes.push({ size: base + (i < extra ? 1 : 0) });
  }
  const out: { members: string[]; team?: boolean; solo?: boolean }[] = [];
  let at = 0;
  for (const s of sizes) {
    const members = list.slice(at, at + s.size);
    at += s.size;
    out.push({ members, ...(s.team ? { team: true } : {}), ...(members.length < 2 ? { solo: true } : {}) });
  }
  return out;
}
