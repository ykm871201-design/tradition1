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

function isOnline(p: Player | undefined, now: number, graceMs: number) {
  if (!p) return false;
  const pr = p.presence;
  if (!pr) return true;
  if (pr.online) return true;
  return now - (pr.lastSeen ?? 0) < graceMs;
}

/* ------------------------------------------------------------------ */
/* 방 만들기 / 참가 / 나가기 */

async function allocateCode(roomId: string, now: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const code = String(randomInt(1000, 10000));
    const ref = db().ref(`roomCodes/${code}`);
    const res = await ref.transaction((cur: { roomId: string; at: number } | null) => {
      // 비어 있거나 아주 오래된 코드만 쓴다
      if (cur && now - (cur.at ?? 0) < ROOM_TTL_MS) return undefined;
      return { roomId, at: now };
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
  const code = await allocateCode(roomId, now);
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
  const link = (await db().ref(`roomCodes/${code}`).get()).val() as { roomId: string } | null;
  if (!link) bad('그런 참여 코드의 방이 없어요. 코드를 다시 확인해 주세요.', 404);
  const roomId = link.roomId;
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

async function deleteRoom(roomId: string, code?: string) {
  const updates: Record<string, null> = {
    [`rooms/${roomId}`]: null,
    [`players/${roomId}`]: null,
    [`gameStates/${roomId}`]: null,
    [`gameActions/${roomId}`]: null,
    [`results/${roomId}`]: null,
  };
  if (code) {
    const link = (await db().ref(`roomCodes/${code}`).get()).val();
    if (link?.roomId === roomId) updates[`roomCodes/${code}`] = null;
  }
  await db().ref().update(updates);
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
    await deleteRoom(roomId, room.code);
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
  await db().ref().update({
    [`results/${roomId}`]: results,
    [`rooms/${roomId}/status`]: 'finished',
    [`rooms/${roomId}/updatedAt`]: now,
  });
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
        const stale = !p || (p.presence && !p.presence.online && now - p.presence.lastSeen > TURN_TIMEOUT_MS);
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
    case 'ping':
      return { ok: true, now: Date.now(), id: randomUUID() };
    default:
      bad('알 수 없는 요청이에요.');
  }
}
