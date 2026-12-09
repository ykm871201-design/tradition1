/** 대전방 공용 타입과 설정 */
import type { GonuVariant } from './gonu.js';

export type GameId = 'yut' | 'gonu' | 'tuho' | 'sangaji';
export const GAME_IDS: GameId[] = ['yut', 'gonu', 'tuho', 'sangaji'];

export const GAME_META: Record<GameId, { name: string; min: number; max: number; defaultMax: number }> = {
  yut: { name: '윷놀이', min: 2, max: 4, defaultMax: 4 },
  gonu: { name: '고누놀이', min: 2, max: 2, defaultMax: 2 },
  tuho: { name: '투호놀이', min: 2, max: 4, defaultMax: 4 },
  sangaji: { name: '산가지놀이', min: 2, max: 4, defaultMax: 4 },
};

export interface RoomSettings {
  yutTeam?: boolean; // 2대2 팀전
  yutPieces?: 2 | 4; // 빠른 놀이 2개, 일반 놀이 4개
  gonuVariant?: GonuVariant;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished' | 'closed';

export interface Room {
  code: string;
  game: GameId;
  hostUid: string;
  status: RoomStatus;
  maxPlayers: number;
  settings: RoomSettings;
  createdAt: number;
  updatedAt: number;
  gameNo: number;
  /** 선생님 수업 방에서 만든 모둠 방이면 교실 정보 */
  classId?: string;
  classGroup?: number;
  classRound?: number;
}

export interface Presence {
  online: boolean;
  lastSeen: number;
}

export interface Player {
  name: string;
  avatar: number;
  joinedAt: number;
  presence?: Presence;
}

export interface ResultRow {
  uid: string;
  name: string;
  avatar: number;
  rank: number;
  score: string; // 화면에 보여 줄 점수 글
  team?: number;
}

export interface Results {
  gameNo: number;
  title: string; // 예: "민지 승리!"
  rows: ResultRow[];
  at: number;
}

export const AVATAR_COUNT = 8;
export const NAME_MAX = 8;
export const HOST_TIMEOUT_MS = 25_000;
export const TURN_TIMEOUT_MS = 40_000;
export const ROOM_TTL_MS = 3 * 60 * 60 * 1000; // 3시간 동안 아무 일도 없으면 정리

export function defaultSettings(game: GameId): RoomSettings {
  if (game === 'yut') return { yutTeam: false, yutPieces: 2 };
  if (game === 'gonu') return { gonuVariant: 'umul' };
  return {};
}

export function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, NAME_MAX);
  return s;
}

/** 참가 순서(입장 시각)대로 정렬한 uid 목록 */
export function playerOrder(players: Record<string, Player> | null | undefined): string[] {
  return Object.entries(players ?? {})
    .filter(([, p]) => p && typeof p.name === 'string')
    .sort((a, b) => a[1].joinedAt - b[1].joinedAt || (a[0] < b[0] ? -1 : 1))
    .map(([uid]) => uid);
}

/** 팀전: 참가 순서대로 청(0)·홍(1) 번갈아 */
export function teamOf(order: string[], uid: string): number {
  return order.indexOf(uid) % 2;
}
export const TEAM_NAMES = ['청팀', '홍팀'];
