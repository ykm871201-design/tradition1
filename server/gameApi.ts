/**
 * 대전방·게임 판정 서버 로직 (Vercel Functions 에서 실행)
 * - 모든 쓰기는 Admin SDK 로만 한다 (클라이언트는 자기 접속 상태만 쓸 수 있다)
 * - runTransaction 으로 동시에 들어온 요청이 상태를 꼬이게 하지 않도록 한다
 * - gameActions 로 같은 행동이 두 번 처리되지 않게 한다
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { Reference } from 'firebase-admin/database';
import { db, verifyUser } from './admin.js';
import {
  AVATAR_COUNT,
  GAME_IDS,
  GAME_META,
  HOST_TIMEOUT_MS,
  ROOM_TTL_MS,
  TEAM_NAMES,
  TURN_TIMEOUT_MS,
  cleanName,
  defaultSettings,
  playerOrder,
  type GameId,
  type Player,
  type ResultRow,
  type Results,
  type Room,
  type RoomSettings,
} from '../shared/rooms.js';
import { createYut, normalizeYut, randomSticks, yutMove, yutRemovePlayer, yutSkipTurn, yutThrow, DONE, type YutState } from '../shared/yut.js';
import { createGonu, gonuForfeit, gonuMove, normalizeGonu, type GonuState } from '../shared/gonu.js';
import { createTuho, normalizeTuho, rankByScore, tuhoRemovePlayer, tuhoThrow, tuhoTimeUp, type TuhoState } from '../shared/tuho.js';
import {
  createSangaji,
  normalizeSangaji,
  pickBattlePuzzles,
  rankSangaji,
  sangajiRemovePlayer,
  sangajiSkip,
  sangajiSubmit,
  sangajiTimeUp,
  type SangajiState,
} from '../shared/sangajiGame.js';
import {
  CLASS_MAX_MEMBERS,
  defaultGroupSize,
  groupSizeRange,
  makeGroups,
  normalizeClass,
  type ClassGroup,
  type ClassInfo,
  type ClassMember,
} from '../shared/classroom.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type AnyState = (YutState | GonuState | TuhoState | SangajiState) & { v: number; gameNo: number; updatedAt: number };

const cryptoRand = () => randomInt(0, 2 ** 32) / 2 ** 32;

/* ------------------------------------------------------------------ */
/* 트랜잭션 도우미 */

/**
 * Admin SDK 트랜잭션은 처음에 캐시가 비어 있으면 null 로 한 번 호출된다.
 * 이때 null 을 그대로 돌려주면 서버의 실제 값으로 다시 호출된다.
 * fn 이 던진 오류는 트랜잭션을 취소하고 그대로 다시 던진다.
 */
async function txn<T>(ref: Reference, fn: (cur: T) => T, notFound = '방을 찾을 수 없어요.'): Promise<T> {
  let error: unknown = null;
  const res = await ref.transaction(
    (cur: T | null) => {
      if (cur === null) return null;
      error = null;
      try {
        return fn(cur);
      } catch (e) {
        error = e;
        return undefined; // 취소
      }
    },
    undefined,
    false,
  );
  if (error) throw error;
  const val = res.snapshot.val();
  if (val === null) throw new HttpError(404, notFound);
  if (!res.committed) throw new HttpError(409, '다른 요청과 겹쳤어요. 다시 해 보세요.');
  return val as T;
}

function bad(msg: string, status = 400): never {
  throw new HttpError(status, msg);
}

/* ------------------------------------------------------------------ */
/* 읽기 도우미 */

async function getRoom(roomId: string): Promise<Room> {
  if (!/^[-A-Za-z0-9_]{6,40}$/.test(roomId ?? '')) bad('방 정보가 올바르지 않아요.');
  const snap = await db().ref(`rooms/${roomId}`).get();
  if (!snap.exists()) bad('방이 사라졌어요. 새 방을 만들어 주세요.', 404);
  return snap.val() as Room;
}

async function getPlayers(roomId: string): Promise<Record<string, Player>> {
  const snap = await db().ref(`players/${roomId}`).get();
  const all = (snap.val() ?? {}) as Record<string, Player>;
  // 이름이 없는 항목(접속 정보만 남은 찌꺼기)은 무시
  return Object.fromEntries(Object.entries(all).filter(([, p]) => p && typeof p.name === 'string'));
}

function requireMember(players: Record<string, Player>, uid: string) {
  if (!players[uid]) bad('이 방의 참가자가 아니에요.', 403);
}

/**
 * 접속 기록이 없는 참가자는 '들어온 시각 이후로 접속하지 않음' 으로 본다.
 * (기록이 없다고 계속 접속 중으로 보면 차례 넘기기·방장 넘기기가 영영 일어나지 않는다)
 */
function presenceOf(p: Pick<Player, 'presence' | 'joinedAt'>): { online: boolean; lastSeen: number } {
  return { online: !!p.presence?.online, lastSeen: p.presence?.lastSeen ?? p.joinedAt ?? 0 };
}

function isOnline(p: Player | undefined, now: number, graceMs: number) {
  if (!p) return false;
  const pr = presenceOf(p);
  return pr.online || now - pr.lastSeen < graceMs;
}

/** Firebase Auth uid (경로에 그대로 쓰이므로 / . # $ [ ] 와 빈 값을 막는다) */
function checkUid(uid: string) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) bad('학생 정보가 올바르지 않아요.');
}

/* ------------------------------------------------------------------ */
/* 방 만들기 / 참가 / 나가기 */

type CodeLink = { roomId?: string; classId?: string; at: number };

async function allocateCode(target: { roomId: string } | { classId: string }, now: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const code = String(randomInt(1000, 10000));
    const ref = db().ref(`roomCodes/${code}`);
    const res = await ref.transaction((cur: CodeLink | null) => {
      // 비어 있거나 아주 오래된 코드만 쓴다
      if (cur && now - (cur.at ?? 0) < ROOM_TTL_MS) return undefined;
      return { ...target, at: now };
    });
    if (res.committed) return code;
  }
  bad('지금은 방을 만들 수 없어요. 잠시 뒤에 다시 해 보세요.', 503);
}

function readProfile(body: any) {
  const name = cleanName(body.name);
  if (!name) bad('닉네임을 입력해 주세요.');
  const avatar = Number(body.avatar);
  if (!Number.isInteger(avatar) || avatar < 0 || avatar >= AVATAR_COUNT) bad('캐릭터를 골라 주세요.');
  return { name, avatar };
}

function readSettings(game: GameId, raw: any, base?: RoomSettings): RoomSettings {
  const s: RoomSettings = { ...(base ?? defaultSettings(game)) };
  if (!raw || typeof raw !== 'object') return s;
  if (game === 'yut') {
    if (raw.yutTeam !== undefined) s.yutTeam = !!raw.yutTeam;
    if (raw.yutPieces !== undefined) s.yutPieces = raw.yutPieces === 4 ? 4 : 2;
  }
  if (game === 'gonu' && raw.gonuVariant !== undefined) s.gonuVariant = raw.gonuVariant === 'hobak' ? 'hobak' : 'umul';
  return s;
}

async function createRoom(uid: string, body: any) {
  const game = body.game as GameId;
  if (!GAME_IDS.includes(game)) bad('놀이를 골라 주세요.');
  const profile = readProfile(body);
  const now = Date.now();
  const roomId = db().ref('rooms').push().key!;
  const code = await allocateCode({ roomId }, now);
  const meta = GAME_META[game];
  const settings = readSettings(game, body.settings);
  let maxPlayers = Number(body.maxPlayers) || meta.defaultMax;
  maxPlayers = Math.max(meta.min, Math.min(meta.max, maxPlayers));
  if (settings.yutTeam) maxPlayers = 4;
  const room: Room = { code, game, hostUid: uid, status: 'waiting', maxPlayers, settings, createdAt: now, updatedAt: now, gameNo: 0 };
  const player: Player = { ...profile, joinedAt: now, presence: { online: true, lastSeen: now } };
  await db().ref().update({ [`rooms/${roomId}`]: room, [`players/${roomId}/${uid}`]: player });
  if (Math.random() < 0.25) cleanupOldRooms(10).catch(() => undefined);
  return { roomId, code };
}

async function joinRoom(uid: string, body: any) {
  const code = String(body.code ?? '').trim();
  if (!/^\d{4}$/.test(code)) bad('참여 코드는 숫자 4자리예요.');
  const profile = readProfile(body);
  const link = (await db().ref(`roomCodes/${code}`).get()).val() as CodeLink | null;
  if (!link) bad('그런 참여 코드의 방이 없어요. 코드를 다시 확인해 주세요.', 404);
  if (link.classId) return joinClass(uid, link.classId, profile);
  const roomId = link.roomId ?? '';
  const roomSnap = await db().ref(`rooms/${roomId}`).get();
  if (!roomSnap.exists()) bad('그런 참여 코드의 방이 없어요. 코드를 다시 확인해 주세요.', 404);
  const room = roomSnap.val() as Room;
  const now = Date.now();
  const existing = await db().ref(`players/${roomId}/${uid}/name`).get();
  if (existing.exists()) {
    // 이미 참가한 학생: 다시 들어오기 (닉네임·캐릭터만 바꿀 수 있다)
    await db().ref(`players/${roomId}/${uid}`).update({ ...profile, presence: { online: true, lastSeen: now } });
    return { roomId, rejoined: true };
  }
  if (room.status !== 'waiting') bad('이미 놀이가 시작된 방이에요. 끝날 때까지 기다려 주세요.', 409);
  // 인원 확인과 추가를 한 번에 (동시에 여러 명이 들어와도 최대 인원을 넘지 않게)
  let full = false;
  await db()
    .ref(`players/${roomId}`)
    .transaction((cur: Record<string, Player> | null) => {
      const players = Object.fromEntries(Object.entries(cur ?? {}).filter(([, p]) => p && typeof p.name === 'string'));
      if (Object.keys(players).length >= room.maxPlayers) {
        full = true;
        return undefined;
      }
      full = false;
      return { ...(cur ?? {}), [uid]: { ...profile, joinedAt: now, presence: { online: true, lastSeen: now } } };
    });
  if (full) bad(`방이 가득 찼어요. (최대 ${room.maxPlayers}명)`, 409);
  // 그 사이에 놀이가 시작되었으면 되돌린다
  const status = (await db().ref(`rooms/${roomId}/status`).get()).val();
  if (status !== 'waiting') {
    await db().ref(`players/${roomId}/${uid}`).remove();
    bad('이미 놀이가 시작된 방이에요.', 409);
  }
  await db().ref(`rooms/${roomId}/updatedAt`).set(now);
  return { roomId };
}

/** 방 하나와 딸린 데이터를 지우는 multi-path update 항목 */
function roomDeletePaths(roomId: string, upd: Record<string, unknown>) {
  upd[`rooms/${roomId}`] = null;
  upd[`players/${roomId}`] = null;
  upd[`gameStates/${roomId}`] = null;
  upd[`gameActions/${roomId}`] = null;
  upd[`results/${roomId}`] = null;
}

async function deleteRoom(roomId: string, code?: string, extra: Record<string, unknown> = {}) {
  const updates: Record<string, unknown> = { ...extra };
  roomDeletePaths(roomId, updates);
  if (code) {
    const link = (await db().ref(`roomCodes/${code}`).get()).val();
    if (link?.roomId === roomId) updates[`roomCodes/${code}`] = null;
  }
  await db().ref().update(updates);
}

/**
 * 이 방이 지금 판의 수업 모둠 방이면 classes/{classId}/groups/{i} 경로를 돌려준다.
 * (지난 판의 방이나 다시 섞은 뒤의 방이면 null)
 */
async function classGroupPath(room: Room, roomId: string): Promise<string | null> {
  if (!room.classId || room.classGroup === undefined) return null;
  const cls = (await db().ref(`classes/${room.classId}`).get()).val() as ClassInfo | null;
  if (!cls || cls.round !== room.classRound) return null;
  const g = cls.groups ? (Object.values(cls.groups) as ClassGroup[])[room.classGroup] : undefined;
  return g?.roomId === roomId ? `classes/${room.classId}/groups/${room.classGroup}` : null;
}

function pickNewHost(players: Record<string, Player>, exclude: string, now: number): string | null {
  const order = playerOrder(players).filter((u) => u !== exclude);
  const online = order.find((u) => isOnline(players[u], now, 5000));
  return online ?? order[0] ?? null;
}

async function leaveRoom(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const room = await getRoom(roomId);
  const players = await getPlayers(roomId);
  if (!players[uid]) return { ok: true };
  const now = Date.now();
  await db().ref(`players/${roomId}/${uid}`).remove();
  delete players[uid];
  if (Object.keys(players).length === 0) {
    // 수업 모둠 방이 놀이 중에 비면 선생님 화면에서 '놀이 중' 으로 남지 않게 끝난 것으로 표시한다
    const extra: Record<string, unknown> = {};
    const base = room.status === 'playing' ? await classGroupPath(room, roomId) : null;
    if (base) {
      extra[`${base}/status`] = 'finished';
      extra[`${base}/title`] = '모둠에 남은 학생이 없어요';
      extra[`classes/${room.classId}/updatedAt`] = now;
    }
    await deleteRoom(roomId, room.code, extra);
    return { ok: true, deleted: true };
  }
  if (room.hostUid === uid) {
    const next = pickNewHost(players, uid, now);
    if (next) await db().ref(`rooms/${roomId}`).update({ hostUid: next, updatedAt: now });
  }
  if (room.status === 'playing') {
    await mutateState(roomId, room, (s) => removeFromGame(s, uid), now).catch(() => undefined);
  }
  return { ok: true };
}

async function updateRoom(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const room = await getRoom(roomId);
  if (room.classId) bad('선생님이 정하는 방이에요.', 403);
  if (room.hostUid !== uid) bad('방장만 바꿀 수 있어요.', 403);
  if (room.status === 'playing') bad('놀이 중에는 바꿀 수 없어요.');
  const players = await getPlayers(roomId);
  const count = Object.keys(players).length;
  const meta = GAME_META[room.game];
  const settings = readSettings(room.game, body.settings, room.settings);
  let maxPlayers = body.maxPlayers !== undefined ? Number(body.maxPlayers) : room.maxPlayers;
  if (!Number.isInteger(maxPlayers)) bad('인원 수가 올바르지 않아요.');
  maxPlayers = Math.max(meta.min, Math.min(meta.max, maxPlayers));
  if (settings.yutTeam) maxPlayers = 4;
  if (maxPlayers < count) bad(`지금 ${count}명이 있어서 ${maxPlayers}명으로 줄일 수 없어요.`);
  await db().ref(`rooms/${roomId}`).update({ settings, maxPlayers, updatedAt: Date.now() });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* 게임 시작 / 다시 하기 */

function buildState(room: Room, order: string[], now: number): AnyState {
  const base = { v: 1, gameNo: room.gameNo, updatedAt: now };
  switch (room.game) {
    case 'yut': {
      const s = createYut(order, { team: !!room.settings.yutTeam, pieceCount: room.settings.yutPieces === 4 ? 4 : 2 });
      if (!s.team) s.turn = randomInt(0, order.length);
      else s.turn = randomInt(0, 2) * 1; // 청팀(0) 또는 홍팀(1)부터
      return { ...s, ...base };
    }
    case 'gonu': {
      const first = randomInt(0, 2);
      const players = first === 0 ? order : [order[1], order[0]];
      return { ...createGonu(room.settings.gonuVariant ?? 'umul', players), ...base };
    }
    case 'tuho':
      return { ...createTuho(order, now), ...base };
    case 'sangaji':
      return { ...createSangaji(order, now, pickBattlePuzzles(cryptoRand)), ...base };
  }
}

async function startGame(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const room0 = await getRoom(roomId);
  if (room0.classId) bad('선생님이 시작하는 방이에요.', 403);
  if (room0.hostUid !== uid) bad('방장만 시작할 수 있어요.', 403);
  const players = await getPlayers(roomId);
  const order = playerOrder(players);
  const meta = GAME_META[room0.game];
  if (order.length < meta.min) bad(`친구가 ${meta.min}명 이상 있어야 시작할 수 있어요.`);
  if (order.length > room0.maxPlayers) bad('인원이 너무 많아요.');
  if (room0.game === 'yut' && room0.settings.yutTeam && order.length !== 4) bad('2대2 팀전은 4명이 모여야 시작할 수 있어요.');
  const now = Date.now();
  const room = await txn<Room>(db().ref(`rooms/${roomId}`), (cur) => {
    if (cur.hostUid !== uid) bad('방장만 시작할 수 있어요.', 403);
    if (cur.status === 'playing' && !body.restart) bad('이미 시작했어요.', 409);
    return { ...cur, status: 'playing', gameNo: (cur.gameNo ?? 0) + 1, updatedAt: now };
  });
  const state = buildState(room, order, now);
  await db().ref().update({
    [`gameStates/${roomId}`]: state,
    [`results/${roomId}`]: null,
    [`gameActions/${roomId}`]: null,
  });
  return { ok: true, gameNo: room.gameNo };
}

async function rematch(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const players = await getPlayers(roomId);
  requireMember(players, uid);
  const now = Date.now();
  await txn<Room>(db().ref(`rooms/${roomId}`), (cur) => {
    if (cur.classId) bad('선생님이 다음 판을 준비해요.', 403);
    if (cur.status === 'playing') return cur; // 이미 다른 친구가 눌렀거나 놀이 중
    return { ...cur, status: 'waiting', updatedAt: now };
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* 게임 행동 */

function normalize(raw: any): AnyState {
  switch (raw.kind) {
    case 'yut':
      return normalizeYut(raw) as AnyState;
    case 'gonu':
      return normalizeGonu(raw) as AnyState;
    case 'tuho':
      return normalizeTuho(raw) as AnyState;
    default:
      return normalizeSangaji(raw) as AnyState;
  }
}

function removeFromGame(s: AnyState, uid: string): AnyState {
  switch (s.kind) {
    case 'yut': {
      const idx = s.players.indexOf(uid);
      return idx < 0 ? s : (yutRemovePlayer(s, idx) as AnyState);
    }
    case 'gonu': {
      const idx = s.players.indexOf(uid);
      return idx < 0 ? s : (gonuForfeit(s, idx as 0 | 1, '상대 친구가 나갔어요.') as AnyState);
    }
    case 'tuho':
      return s.per[uid] ? (tuhoRemovePlayer(s, uid) as AnyState) : s;
    case 'sangaji':
      return s.per[uid] ? (sangajiRemovePlayer(s, uid) as AnyState) : s;
  }
}

/**
 * 게임 상태를 트랜잭션으로 바꾸고, 끝났으면 결과와 방 상태를 기록한다.
 */
async function mutateState(
  roomId: string,
  room: Room,
  fn: (s: AnyState) => AnyState,
  now: number,
  expectedV?: number,
): Promise<AnyState> {
  let wasFinished = false;
  const next = await txn<any>(
    db().ref(`gameStates/${roomId}`),
    (raw) => {
      const s = normalize(raw);
      if (s.gameNo !== room.gameNo) bad('지난 놀이의 요청이에요.', 409);
      wasFinished = !!s.finished;
      if (s.finished) bad('놀이가 이미 끝났어요.', 409);
      if (expectedV !== undefined && s.v !== expectedV) bad('화면이 최신이 아니에요. 잠시 후 다시 해 보세요.', 409);
      const ns = fn(s);
      return { ...ns, v: s.v + 1, gameNo: s.gameNo, updatedAt: now };
    },
    '놀이 정보를 찾을 수 없어요.',
  );
  const state = normalize(next);
  if (state.finished && !wasFinished) await finishGame(roomId, room, state, now);
  else await db().ref(`rooms/${roomId}/updatedAt`).set(now);
  return state;
}

async function finishGame(roomId: string, room: Room, s: AnyState, now: number) {
  const players = await getPlayers(roomId);
  const info = (uid: string) => ({ uid, name: players[uid]?.name ?? '나간 친구', avatar: players[uid]?.avatar ?? 0 });
  let rows: ResultRow[] = [];
  let title = '';
  if (s.kind === 'yut') {
    const done = (side: number) => s.pieces[side].filter((p) => p === DONE).length;
    rows = s.players.map((uid, i) => {
      const side = s.sideOf[i];
      return {
        ...info(uid),
        rank: s.winnerSide === side ? 1 : 2,
        score: `도착한 말 ${done(side)}/${s.pieces[side].length}`,
        ...(s.team ? { team: side } : {}),
      };
    });
    rows.sort((a, b) => a.rank - b.rank);
    if (s.winnerSide === null) title = '모두 수고했어요!';
    else if (s.team) title = `${TEAM_NAMES[s.winnerSide]} 승리!`;
    else title = `${info(s.players[s.sideOf.indexOf(s.winnerSide)]).name} 승리!`;
  } else if (s.kind === 'gonu') {
    rows = s.players.map((uid, i) => ({
      ...info(uid),
      rank: s.draw ? 1 : s.winner === i ? 1 : 2,
      score: s.draw ? '비김' : s.winner === i ? '이김' : '아쉬워요',
    }));
    rows.sort((a, b) => a.rank - b.rank);
    title = s.draw ? '무승부! 둘 다 잘했어요' : `${rows[0].name} 승리!`;
  } else if (s.kind === 'tuho') {
    const ranked = rankByScore(s.players.map((uid) => ({ uid, score: s.per[uid]?.score ?? 0 })));
    rows = ranked.map((r) => ({ ...info(r.uid), rank: r.rank, score: `${r.score}점` }));
    const winners = rows.filter((r) => r.rank === 1);
    title = winners.length > 1 ? `${winners.map((w) => w.name).join(', ')} 공동 1등!` : `${winners[0]?.name ?? ''} 1등!`;
  } else {
    const ranked = rankSangaji(s.players.map((uid) => ({ uid, solved: s.per[uid]?.solved ?? 0, totalMs: s.per[uid]?.totalMs ?? 0 })));
    rows = ranked.map((r) => ({ ...info(r.uid), rank: r.rank, score: `${r.solved}문제 · ${(r.totalMs / 1000).toFixed(1)}초` }));
    const winners = rows.filter((r) => r.rank === 1);
    title = winners.length > 1 ? `${winners.map((w) => w.name).join(', ')} 공동 1등!` : `${winners[0]?.name ?? ''} 1등!`;
  }
  const results: Results = { gameNo: room.gameNo, title, rows, at: now };
  const upd: Record<string, unknown> = {
    [`results/${roomId}`]: results,
    [`rooms/${roomId}/status`]: 'finished',
    [`rooms/${roomId}/updatedAt`]: now,
  };
  // 선생님 수업 방의 모둠이면 선생님 화면에 결과를 알린다
  const base = await classGroupPath(room, roomId);
  if (base) {
    upd[`${base}/status`] = 'finished';
    upd[`${base}/title`] = title;
    upd[`${base}/rows`] = rows;
    upd[`classes/${room.classId}/updatedAt`] = now;
  }
  await db().ref().update(upd);
}

async function claimAction(roomId: string, actionId: string, uid: string, now: number): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(actionId)) bad('요청 번호가 올바르지 않아요.');
  const res = await db()
    .ref(`gameActions/${roomId}/${actionId}`)
    .transaction((cur) => (cur ? undefined : { uid, at: now }));
  return res.committed;
}

async function gameAction(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const room = await getRoom(roomId);
  if (room.status !== 'playing') bad('놀이 중이 아니에요.', 409);
  const players = await getPlayers(roomId);
  requireMember(players, uid);
  const now = Date.now();
  const actionId = String(body.actionId ?? '');
  if (!(await claimAction(roomId, actionId, uid, now))) return { ok: true, duplicate: true };
  const type = String(body.type ?? '');
  const expectedV = body.v === undefined ? undefined : Number(body.v);
  let extra: Record<string, unknown> = {};
  try {
    const state = await mutateState(
      roomId,
      room,
      (s) => {
        if (s.kind === 'yut') {
          const idx = s.players.indexOf(uid);
          if (idx < 0) bad('이 놀이의 참가자가 아니에요.', 403);
          if (s.turn !== idx) bad('내 차례가 아니에요.', 409);
          if (type === 'throw') {
            const sticks = randomSticks(cryptoRand);
            extra = { sticks };
            return yutThrow(s, sticks) as AnyState;
          }
          if (type === 'move') return yutMove(s, Number(body.piece), Number(body.value)) as AnyState;
          bad('알 수 없는 행동이에요.');
        }
        if (s.kind === 'gonu') {
          const idx = s.players.indexOf(uid);
          if (idx < 0) bad('이 놀이의 참가자가 아니에요.', 403);
          if (s.turn !== idx) bad('내 차례가 아니에요.', 409);
          if (type !== 'move') bad('알 수 없는 행동이에요.');
          return gonuMove(s, Number(body.from), Number(body.to)) as AnyState;
        }
        if (s.kind === 'tuho') {
          if (type !== 'throw') bad('알 수 없는 행동이에요.');
          const ns = tuhoThrow(s, uid, Number(body.index), { angle: Number(body.angle), power: Number(body.power) }, now);
          extra = { hit: ns.per[uid].last?.hit };
          return ns as AnyState;
        }
        if (type === 'submit') {
          const sticks = Array.isArray(body.sticks) ? body.sticks.map(String).slice(0, 60) : [];
          return sangajiSubmit(s, uid, Number(body.index), sticks, now) as AnyState;
        }
        if (type === 'skip') return sangajiSkip(s, uid, Number(body.index), now) as AnyState;
        bad('알 수 없는 행동이에요.');
      },
      now,
      expectedV,
    );
    return { ok: true, v: state.v, ...extra };
  } catch (e) {
    // 처리되지 않은 행동은 기록을 지워 다시 시도할 수 있게 한다
    await db().ref(`gameActions/${roomId}/${actionId}`).remove().catch(() => undefined);
    if (e instanceof HttpError) throw e;
    if (e instanceof Error) throw new HttpError(400, e.message);
    throw e;
  }
}

/**
 * 시간 관련 처리: 제한 시간 종료, 오래 끊긴 학생 차례 넘기기, 방장 넘기기.
 * 방에 있는 아무 학생이나 부를 수 있고, 서버가 조건을 직접 확인한다.
 */
async function tick(uid: string, body: any) {
  const roomId = String(body.roomId ?? '');
  const room = await getRoom(roomId);
  const players = await getPlayers(roomId);
  requireMember(players, uid);
  const now = Date.now();
  const done: string[] = [];
  // 방장이 오래 끊겼으면 다른 학생에게 넘긴다
  const host = players[room.hostUid];
  if (!host || !isOnline(host, now, HOST_TIMEOUT_MS)) {
    const next = pickNewHost(players, room.hostUid, now);
    if (next && next !== room.hostUid && isOnline(players[next], now, 5000)) {
      await txn<Room>(db().ref(`rooms/${roomId}`), (cur) => {
        if (cur.hostUid !== room.hostUid) return cur;
        return { ...cur, hostUid: next, updatedAt: now };
      });
      done.push('host');
    }
  }
  if (room.status === 'playing') {
    const raw = (await db().ref(`gameStates/${roomId}`).get()).val();
    if (raw && !raw.finished) {
      const s = normalize(raw);
      if ((s.kind === 'tuho' || s.kind === 'sangaji') && now >= s.endAt) {
        await mutateState(roomId, room, (x) => (x.kind === 'tuho' ? tuhoTimeUp(x, now) : sangajiTimeUp(x as SangajiState, now)) as AnyState, now).catch(
          () => undefined,
        );
        done.push('timeup');
      }
      if (s.kind === 'yut' || s.kind === 'gonu') {
        const turnUid = s.kind === 'yut' ? s.players[s.turn] : s.players[s.turn];
        const p = players[turnUid];
        const pr = p ? presenceOf(p) : null;
        const stale = !pr || (!pr.online && now - pr.lastSeen > TURN_TIMEOUT_MS);
        if (stale && turnUid !== uid) {
          if (s.kind === 'yut') {
            await mutateState(roomId, room, (x) => {
              if ((x as YutState).players[(x as YutState).turn] !== turnUid) return x;
              return (p ? yutSkipTurn(x as YutState) : yutRemovePlayer(x as YutState, (x as YutState).players.indexOf(turnUid))) as AnyState;
            }, now).catch(() => undefined);
            done.push('skip');
          } else {
            await mutateState(
              roomId,
              room,
              (x) => gonuForfeit(x as GonuState, (x as GonuState).players.indexOf(turnUid) as 0 | 1, '상대 친구의 연결이 오래 끊겼어요.') as AnyState,
              now,
            ).catch(() => undefined);
            done.push('forfeit');
          }
        }
      }
    }
  }
  return { ok: true, done };
}

/* ------------------------------------------------------------------ */
/* 선생님 수업 방 */

function checkId(id: string, what = '수업 방') {
  if (!/^[-A-Za-z0-9_]{6,40}$/.test(id ?? '')) bad(`${what} 정보가 올바르지 않아요.`);
}

async function getClass(classId: string): Promise<ClassInfo> {
  checkId(classId);
  const snap = await db().ref(`classes/${classId}`).get();
  if (!snap.exists()) bad('수업 방이 없어졌어요.', 404);
  return normalizeClass(snap.val());
}

async function requireTeacher(classId: string, uid: string): Promise<ClassInfo> {
  const cls = await getClass(classId);
  if (cls.teacherUid !== uid) bad('선생님만 할 수 있어요.', 403);
  return cls;
}

async function getMembers(classId: string): Promise<Record<string, ClassMember>> {
  const all = ((await db().ref(`classMembers/${classId}`).get()).val() ?? {}) as Record<string, ClassMember>;
  return Object.fromEntries(Object.entries(all).filter(([, m]) => m && typeof m.name === 'string'));
}

function readGroupSize(game: GameId, raw: unknown, fallback: number): number {
  const [min, max] = groupSizeRange(game);
  const n = raw === undefined ? fallback : Number(raw);
  if (!Number.isInteger(n)) bad('모둠 인원이 올바르지 않아요.');
  return Math.max(min, Math.min(max, n));
}

async function createClass(uid: string, body: any) {
  const game = body.game as GameId;
  if (!GAME_IDS.includes(game)) bad('놀이를 골라 주세요.');
  const now = Date.now();
  const classId = db().ref('classes').push().key!;
  const code = await allocateCode({ classId }, now);
  const cls: ClassInfo = {
    code,
    game,
    teacherUid: uid,
    status: 'gathering',
    groupSize: readGroupSize(game, body.groupSize, defaultGroupSize(game)),
    settings: readSettings(game, body.settings),
    round: 0,
    createdAt: now,
    updatedAt: now,
  };
  await db().ref(`classes/${classId}`).set(cls);
  if (Math.random() < 0.25) cleanupOldRooms(10).catch(() => undefined);
  return { classId, code };
}

async function joinClass(uid: string, classId: string, profile: { name: string; avatar: number }) {
  const cls = await getClass(classId);
  if (cls.teacherUid === uid) return { classId, teacher: true };
  const now = Date.now();
  const presence = { online: true, lastSeen: now };
  const ref = db().ref(`classMembers/${classId}/${uid}`);
  const existing = (await ref.get()).val() as ClassMember | null;
  if (existing?.name) {
    await ref.update({ ...profile, presence });
    return { classId, rejoined: true };
  }
  // 인원 확인과 추가를 한 번에 (여러 명이 동시에 들어와도 정원을 넘지 않게)
  let full = false;
  let rejoined = false;
  const res = await db()
    .ref(`classMembers/${classId}`)
    .transaction((cur: Record<string, ClassMember> | null) => {
      const all = cur ?? {};
      const mine = all[uid];
      full = false;
      rejoined = !!(mine && typeof mine.name === 'string');
      if (rejoined) return { ...all, [uid]: { ...mine, ...profile, presence } };
      const count = Object.values(all).filter((m) => m && typeof m.name === 'string').length;
      if (count >= CLASS_MAX_MEMBERS) {
        full = true;
        return undefined;
      }
      return { ...all, [uid]: { ...profile, joinedAt: now, presence } satisfies ClassMember };
    });
  if (full) bad(`수업 방이 가득 찼어요. (최대 ${CLASS_MAX_MEMBERS}명)`, 409);
  if (!res.committed) bad('다른 요청과 겹쳤어요. 다시 해 보세요.', 409);
  await db().ref(`classes/${classId}/updatedAt`).set(now);
  return rejoined ? { classId, rejoined: true } : { classId };
}

async function updateClass(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const cls = await requireTeacher(classId, uid);
  if (cls.status === 'playing') bad('놀이를 멈춘 뒤에 바꿀 수 있어요.');
  const settings = readSettings(cls.game, body.settings, cls.settings);
  const groupSize = readGroupSize(cls.game, body.groupSize, cls.groupSize);
  const regroup = groupSize !== cls.groupSize || !!settings.yutTeam !== !!cls.settings.yutTeam;
  await db()
    .ref(`classes/${classId}`)
    .update({
      settings,
      groupSize,
      updatedAt: Date.now(),
      // 모둠 크기가 바뀌면 다시 섞어야 한다
      ...(regroup ? { groups: null, status: 'gathering' } : {}),
    });
  return { ok: true, regrouped: regroup };
}

/** 진행 중인 모둠 방을 닫고 학생들의 배정을 지운다 (multi-path update 용 목록을 채운다) */
async function closeRound(classId: string, cls: ClassInfo, upd: Record<string, unknown>, now: number) {
  const groups = cls.groups ?? [];
  // 이미 지워진 방(학생이 모두 나감)에 status 만 써서 빈 방 노드를 다시 만들지 않는다
  const roomStatus = await Promise.all(
    groups.map(async (g) => (g.roomId && g.status === 'playing' ? (await db().ref(`rooms/${g.roomId}/status`).get()).val() : null)),
  );
  groups.forEach((g, i) => {
    if (g.roomId && roomStatus[i] === 'playing') {
      upd[`rooms/${g.roomId}/status`] = 'closed';
      upd[`rooms/${g.roomId}/updatedAt`] = now;
    }
    for (const m of g.members ?? []) upd[`classMembers/${classId}/${m.uid}/assign`] = null;
  });
}

/** 다음 판을 위한 모둠 (결과는 지우고, 학생이 모두 빠진 모둠은 없앤다) */
function freshGroups(groups: ClassGroup[]): ClassGroup[] {
  return groups
    .filter((g) => (g.members ?? []).length > 0)
    .map((g) => ({ members: g.members ?? [], ...(g.team ? { team: true } : {}), ...(g.solo ? { solo: true } : {}), status: 'ready' as const }));
}

async function shuffleClass(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const cls = await requireTeacher(classId, uid);
  const members = await getMembers(classId);
  const now = Date.now();
  const here = Object.keys(members).filter((u) => isOnline(members[u] as Player, now, 15_000));
  if (here.length < 2) bad('접속한 학생이 2명 이상 있어야 모둠을 지을 수 있어요.');
  const made = makeGroups(here, cls.game, cls.groupSize, !!(cls.game === 'yut' && cls.settings.yutTeam), cryptoRand);
  const groups: ClassGroup[] = made.map((g) => ({
    members: g.members.map((u) => ({ uid: u, name: members[u].name, avatar: members[u].avatar })),
    ...(g.team ? { team: true } : {}),
    ...(g.solo ? { solo: true } : {}),
    status: 'ready',
  }));
  const upd: Record<string, unknown> = {};
  if (cls.status === 'playing') await closeRound(classId, cls, upd, now);
  upd[`classes/${classId}/groups`] = groups;
  upd[`classes/${classId}/status`] = 'grouped';
  upd[`classes/${classId}/updatedAt`] = now;
  await db().ref().update(upd);
  return { ok: true, groups: groups.length };
}

async function startClass(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const before = await requireTeacher(classId, uid);
  if (!before.groups?.length) bad('먼저 모둠을 지어 주세요.');
  const members = await getMembers(classId);
  const now = Date.now();
  // 시작 번호를 먼저 올려 두 번 눌러도 섞이지 않게 한다
  const cls = normalizeClass(
    await txn<ClassInfo>(
      db().ref(`classes/${classId}`),
      (cur) => {
        if (cur.teacherUid !== uid) bad('선생님만 할 수 있어요.', 403);
        if (!cur.groups || !Object.keys(cur.groups).length) bad('먼저 모둠을 지어 주세요.');
        return { ...cur, round: (cur.round ?? 0) + 1, status: 'playing', updatedAt: now };
      },
      '수업 방이 없어졌어요.',
    ),
  );
  const round = cls.round;
  const upd: Record<string, unknown> = {};
  if (before.status === 'playing') await closeRound(classId, before, upd, now);
  const groups: ClassGroup[] = [];
  (cls.groups ?? []).forEach((g0, i) => {
    // 그사이 내보낸 학생은 뺀다
    const list = (g0.members ?? []).filter((m) => members[m.uid]);
    const g: ClassGroup = { members: list, status: 'playing' };
    if (list.length === 0) {
      groups.push({ ...g, status: 'finished', title: '모둠에 남은 학생이 없어요' });
      return;
    }
    if (list.length === 1) {
      g.solo = true;
      upd[`classMembers/${classId}/${list[0].uid}/assign`] = { round, group: i, solo: true };
      groups.push(g);
      return;
    }
    const team = !!(g0.team && list.length === 4);
    if (team) g.team = true;
    const roomId = db().ref('rooms').push().key!;
    const room: Room = {
      code: '',
      game: cls.game,
      hostUid: list[0].uid,
      status: 'playing',
      maxPlayers: list.length,
      settings: { ...cls.settings, ...(cls.game === 'yut' ? { yutTeam: team } : {}) },
      createdAt: now,
      updatedAt: now,
      gameNo: 1,
      classId,
      classGroup: i,
      classRound: round,
    };
    const order = list.map((m) => m.uid);
    upd[`rooms/${roomId}`] = room;
    list.forEach((m, k) => {
      // 아직 이 방에 접속하지 않은 상태로 시작한다. 학생 화면이 열리면 usePresence 가 online 으로 바꾼다.
      // (접속 기록이 없으면 끝내 들어오지 않은 학생의 차례가 영영 넘어가지 않는다)
      upd[`players/${roomId}/${m.uid}`] = {
        name: m.name,
        avatar: m.avatar,
        joinedAt: now + k,
        presence: { online: false, lastSeen: now },
      } satisfies Player;
      upd[`classMembers/${classId}/${m.uid}/assign`] = { round, group: i, roomId };
    });
    upd[`gameStates/${roomId}`] = buildState(room, order, now);
    g.roomId = roomId;
    groups.push(g);
  });
  upd[`classes/${classId}/groups`] = groups;
  await db().ref().update(upd);
  return { ok: true, round, rooms: groups.filter((g) => g.roomId).length };
}

async function stopClass(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const cls = await requireTeacher(classId, uid);
  const now = Date.now();
  const upd: Record<string, unknown> = {};
  await closeRound(classId, cls, upd, now);
  const groups = freshGroups(cls.groups ?? []);
  upd[`classes/${classId}/groups`] = groups.length ? groups : null;
  upd[`classes/${classId}/status`] = groups.length ? 'grouped' : 'gathering';
  upd[`classes/${classId}/updatedAt`] = now;
  await db().ref().update(upd);
  return { ok: true };
}

async function kickMember(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const target = String(body.uid ?? '');
  const cls = await requireTeacher(classId, uid);
  checkUid(target);
  const member = (await db().ref(`classMembers/${classId}/${target}`).get()).val() as ClassMember | null;
  if (!member) return { ok: true };
  const roomId = cls.status === 'playing' && member.assign?.round === cls.round ? member.assign.roomId : undefined;
  // 놀이에서 빼면 놀이가 끝나 모둠 결과가 기록될 수 있다 (finishGame)
  if (roomId) await leaveRoom(target, { roomId }).catch(() => undefined);
  // 그래서 미리 읽어 둔 cls 로 groups 전체를 덮어쓰지 않고, 최신 모둠에서 이 학생만 뺀다
  const now = Date.now();
  await db()
    .ref(`classes/${classId}`)
    .transaction((cur: any) => {
      if (cur === null) return null; // 캐시가 비어 있을 때의 첫 호출 (또는 이미 지워진 수업)
      if (!cur.groups) return cur;
      const c = normalizeClass(cur);
      let groups = (c.groups ?? []).map((g) => ({ ...g, members: g.members.filter((m) => m.uid !== target) }));
      // 놀이 중에는 모둠 번호가 방과 이어져 있으므로 빈 모둠도 남겨 둔다
      if (c.status !== 'playing') groups = groups.filter((g) => g.members.length > 0);
      const status = c.status === 'grouped' && groups.length === 0 ? 'gathering' : c.status;
      return { ...cur, groups: groups.length ? groups : null, status, updatedAt: now };
    });
  await db().ref(`classMembers/${classId}/${target}`).remove();
  return { ok: true };
}

async function deleteClass(classId: string, cls: ClassInfo | null) {
  const upd: Record<string, unknown> = {
    [`classes/${classId}`]: null,
    [`classMembers/${classId}`]: null,
  };
  if (cls) {
    // 모둠 방과 그 놀이 정보도 함께 지운다 (status 만 쓰면 지워진 방이 빈 노드로 다시 생길 수 있다)
    for (const g of cls.groups ?? []) if (g.roomId) roomDeletePaths(g.roomId, upd);
    if (cls.code) {
      const link = (await db().ref(`roomCodes/${cls.code}`).get()).val() as CodeLink | null;
      if (link?.classId === classId) upd[`roomCodes/${cls.code}`] = null;
    }
  }
  await db().ref().update(upd);
}

async function endClass(uid: string, body: any) {
  const classId = String(body.classId ?? '');
  const cls = await requireTeacher(classId, uid);
  await deleteClass(classId, cls);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* 오래된 방 정리 */

export async function cleanupOldRooms(limit = 100): Promise<number> {
  const cutoff = Date.now() - ROOM_TTL_MS;
  const snap = await db().ref('rooms').orderByChild('updatedAt').endAt(cutoff).limitToFirst(limit).get();
  let n = 0;
  const tasks: Promise<void>[] = [];
  snap.forEach((child) => {
    const room = child.val() as Room;
    tasks.push(deleteRoom(child.key!, room?.code));
    n++;
  });
  await Promise.all(tasks);
  // 오래된 수업 방
  const classes = await db().ref('classes').orderByChild('updatedAt').endAt(cutoff).limitToFirst(limit).get();
  const ctasks: Promise<void>[] = [];
  classes.forEach((child) => {
    ctasks.push(deleteClass(child.key!, normalizeClass(child.val())));
  });
  await Promise.all(ctasks);
  // 주인 없는 참여 코드 정리
  const codes = await db().ref('roomCodes').orderByChild('at').endAt(cutoff).limitToFirst(limit).get();
  const upd: Record<string, null> = {};
  codes.forEach((c) => {
    upd[`roomCodes/${c.key}`] = null;
  });
  if (Object.keys(upd).length) await db().ref().update(upd);
  return n;
}

/* ------------------------------------------------------------------ */

export async function handleGameRequest(body: any, idToken: string | undefined): Promise<any> {
  const uid = await verifyUser(idToken);
  const op = String(body?.op ?? '');
  switch (op) {
    case 'createRoom':
      return createRoom(uid, body);
    case 'joinRoom':
      return joinRoom(uid, body);
    case 'leaveRoom':
      return leaveRoom(uid, body);
    case 'updateRoom':
      return updateRoom(uid, body);
    case 'startGame':
      return startGame(uid, body);
    case 'rematch':
      return rematch(uid, body);
    case 'action':
      return gameAction(uid, body);
    case 'tick':
      return tick(uid, body);
    case 'createClass':
      return createClass(uid, body);
    case 'updateClass':
      return updateClass(uid, body);
    case 'shuffleClass':
      return shuffleClass(uid, body);
    case 'startClass':
      return startClass(uid, body);
    case 'stopClass':
      return stopClass(uid, body);
    case 'kickMember':
      return kickMember(uid, body);
    case 'endClass':
      return endClass(uid, body);
    case 'ping':
      return { ok: true, now: Date.now(), id: randomUUID() };
    default:
      bad('알 수 없는 요청이에요.');
  }
}
