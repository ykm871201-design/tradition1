/**
 * 서버 API 통합 테스트 (Firebase Emulator 필요)
 *   npm run test:api
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { handleGameRequest } from '../../server/gameApi';
import { db } from '../../server/admin';
import { normalizeYut, yutAiChoose } from '../../shared/yut';
import { normalizeGonu, gonuAiChoose } from '../../shared/gonu';
import { puzzleById } from '../../shared/sangaji';
import { solve } from '../../shared/sangajiSolver';

const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';

async function anonUser(): Promise<{ token: string; uid: string }> {
  const r = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  const j: any = await r.json();
  return { token: j.idToken, uid: j.localId };
}

let n = 0;
const aid = () => `act_${Date.now()}_${n++}_${Math.random().toString(36).slice(2, 8)}`;

async function call(u: { token: string }, body: any) {
  return handleGameRequest(body, u.token);
}
async function expectErr(p: Promise<any>, re: RegExp) {
  await expect(p).rejects.toThrow(re);
}

async function makeRoom(game: string, count: number, settings: any = {}) {
  const users = await Promise.all(Array.from({ length: count }, () => anonUser()));
  const { roomId, code } = await call(users[0], { op: 'createRoom', game, name: '방장', avatar: 0, settings });
  for (let i = 1; i < count; i++) await call(users[i], { op: 'joinRoom', code, name: `친구${i}`, avatar: i % 8 });
  return { users, roomId, code };
}
const state = async (roomId: string) => (await db().ref(`gameStates/${roomId}`).get()).val();
const room = async (roomId: string) => (await db().ref(`rooms/${roomId}`).get()).val();

beforeAll(async () => {
  await db().ref().set(null);
});

describe('대전방', () => {
  it('방 만들기, 참가, 인원 초과, 잘못된 코드', async () => {
    const { users, roomId, code } = await makeRoom('tuho', 4);
    expect(code).toMatch(/^\d{4}$/);
    const extra = await anonUser();
    await expectErr(call(extra, { op: 'joinRoom', code, name: '늦은친구', avatar: 1 }), /가득/);
    await expectErr(call(extra, { op: 'joinRoom', code: '12a4', name: 'x', avatar: 1 }), /4자리/);
    const wrong = code === '9999' ? '9998' : String(Number(code) + 1);
    const link = (await db().ref(`roomCodes/${wrong}`).get()).val();
    if (!link) await expectErr(call(extra, { op: 'joinRoom', code: wrong, name: 'x', avatar: 1 }), /없어요/);
    await expectErr(call(extra, { op: 'joinRoom', code, name: '', avatar: 1 }), /닉네임/);
    // 다시 들어오기(새로고침)는 허용
    const again = await call(users[2], { op: 'joinRoom', code, name: '친구2', avatar: 2 });
    expect(again.rejoined).toBe(true);
    // 방장 아닌 학생은 시작 불가
    await expectErr(call(users[1], { op: 'startGame', roomId }), /방장/);
    await expectErr(call(users[1], { op: 'updateRoom', roomId, maxPlayers: 3 }), /방장/);
    await expectErr(call(users[0], { op: 'updateRoom', roomId, maxPlayers: 3 }), /줄일 수 없어요/);
  });

  it('동시에 여러 명이 들어와도 최대 인원을 넘지 않는다', async () => {
    const host = await anonUser();
    const { code, roomId } = await call(host, { op: 'createRoom', game: 'sangaji', name: '방장', avatar: 0, maxPlayers: 4 });
    const others = await Promise.all(Array.from({ length: 8 }, () => anonUser()));
    const results = await Promise.allSettled(others.map((u, i) => call(u, { op: 'joinRoom', code, name: `동시${i}`, avatar: 1 })));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    expect(ok).toBe(3);
    const players = (await db().ref(`players/${roomId}`).get()).val();
    expect(Object.keys(players).length).toBe(4);
  });

  it('놀이 중에는 새로 들어올 수 없고, 방장이 나가면 방장이 넘어간다', async () => {
    const { users, roomId, code } = await makeRoom('gonu', 2, { gonuVariant: 'hobak' });
    await call(users[0], { op: 'startGame', roomId });
    const late = await anonUser();
    await expectErr(call(late, { op: 'joinRoom', code, name: '늦음', avatar: 0 }), /가득|시작/);
    await call(users[0], { op: 'leaveRoom', roomId });
    const r = await room(roomId);
    expect(r.hostUid).toBe(users[1].uid);
    // 혼자 남은 학생이 이긴다
    expect(r.status).toBe('finished');
    const res = (await db().ref(`results/${roomId}`).get()).val();
    expect(res.rows[0].uid).toBe(users[1].uid);
    await call(users[1], { op: 'leaveRoom', roomId });
    expect(await room(roomId)).toBeNull();
    expect((await db().ref(`roomCodes/${code}`).get()).val()).toBeNull();
  });

  it('오래 끊긴 방장은 자동으로 넘어간다', async () => {
    const { users, roomId } = await makeRoom('tuho', 2);
    await db().ref(`players/${roomId}/${users[0].uid}/presence`).set({ online: false, lastSeen: Date.now() - 60_000 });
    const out = await call(users[1], { op: 'tick', roomId });
    expect(out.done).toContain('host');
    expect((await room(roomId)).hostUid).toBe(users[1].uid);
  });
});

describe('윷놀이 서버 판정', () => {
  it('차례, 중복 요청, 상태 버전, 끝까지 진행', async () => {
    const { users, roomId } = await makeRoom('yut', 3, { yutPieces: 2 });
    await call(users[0], { op: 'startGame', roomId });
    let s = normalizeYut(await state(roomId));
    const byUid = Object.fromEntries(users.map((u) => [u.uid, u]));
    const cur = () => byUid[s.players[s.turn]];
    const other = users.find((u) => u.uid !== s.players[s.turn])!;
    await expectErr(call(other, { op: 'action', roomId, actionId: aid(), type: 'throw', v: (await state(roomId)).v }), /차례/);
    // 같은 actionId 두 번 → 한 번만 처리
    const id = aid();
    const v = (await state(roomId)).v;
    const r1 = await call(cur(), { op: 'action', roomId, actionId: id, type: 'throw', v });
    const r2 = await call(cur(), { op: 'action', roomId, actionId: id, type: 'throw', v });
    expect(r1.sticks).toHaveLength(4);
    expect(r2.duplicate).toBe(true);
    // 옛 버전으로 보낸 요청 거절 (두 번 터치)
    s = normalizeYut(await state(roomId));
    if (s.throwsLeft > 0) await expectErr(call(cur(), { op: 'action', roomId, actionId: aid(), type: 'throw', v }), /최신/);
    let guard = 0;
    for (;;) {
      const raw = await state(roomId);
      s = normalizeYut(raw);
      if (s.finished || guard++ > 600) break;
      if (s.throwsLeft > 0) await call(cur(), { op: 'action', roomId, actionId: aid(), type: 'throw', v: raw.v });
      else {
        const o = yutAiChoose(s)!;
        await call(cur(), { op: 'action', roomId, actionId: aid(), type: 'move', piece: o.piece, value: o.value, v: raw.v });
      }
    }
    expect(s.finished).toBe(true);
    expect((await room(roomId)).status).toBe('finished');
    const res = (await db().ref(`results/${roomId}`).get()).val();
    expect(res.rows).toHaveLength(3);
    expect(res.title).toMatch(/승리/);
    // 끝난 뒤 행동 거절, 재대결
    await expectErr(call(users[0], { op: 'action', roomId, actionId: aid(), type: 'throw' }), /놀이 중이 아니에요/);
    await call(users[1], { op: 'rematch', roomId });
    expect((await room(roomId)).status).toBe('waiting');
    await call(users[0], { op: 'startGame', roomId });
    expect((await state(roomId)).gameNo).toBe(2);
  });

  it('잘못된 이동은 거절', async () => {
    const { users, roomId } = await makeRoom('yut', 2);
    await call(users[0], { op: 'startGame', roomId });
    const raw = await state(roomId);
    const s = normalizeYut(raw);
    const u = users.find((x) => x.uid === s.players[s.turn])!;
    await expectErr(call(u, { op: 'action', roomId, actionId: aid(), type: 'move', piece: 0, value: 3, v: raw.v }), /던져요/);
  });

  it('2대2 팀전', async () => {
    const { users, roomId } = await makeRoom('yut', 4, { yutTeam: true, yutPieces: 2 });
    await call(users[0], { op: 'startGame', roomId });
    const s = normalizeYut(await state(roomId));
    expect(s.team).toBe(true);
    expect(s.sideOf).toEqual([0, 1, 0, 1]);
  });

  it('팀전은 4명이 아니면 시작할 수 없다', async () => {
    const { users, roomId } = await makeRoom('yut', 3, { yutTeam: true });
    await expectErr(call(users[0], { op: 'startGame', roomId }), /4명/);
  });
});

describe('고누놀이 서버 판정', () => {
  it('규칙에 맞지 않는 이동 거절, 끝까지 진행', async () => {
    for (const variant of ['umul', 'hobak']) {
      const { users, roomId } = await makeRoom('gonu', 2, { gonuVariant: variant });
      await call(users[0], { op: 'startGame', roomId });
      let raw = await state(roomId);
      let s = normalizeGonu(raw);
      const byUid = Object.fromEntries(users.map((u) => [u.uid, u]));
      await expectErr(call(byUid[s.players[s.turn]], { op: 'action', roomId, actionId: aid(), type: 'move', from: 0, to: 2, v: raw.v }), /움직일 수 없어요/);
      await expectErr(call(byUid[s.players[1 - s.turn]], { op: 'action', roomId, actionId: aid(), type: 'move', from: 0, to: 4, v: raw.v }), /차례/);
      let guard = 0;
      while (!s.finished && guard++ < 100) {
        const m = gonuAiChoose(s)!;
        await call(byUid[s.players[s.turn]], { op: 'action', roomId, actionId: aid(), type: 'move', from: m.from, to: m.to, v: raw.v });
        raw = await state(roomId);
        s = normalizeGonu(raw);
      }
      expect(s.finished).toBe(true);
      expect((await room(roomId)).status).toBe('finished');
    }
  });
});

describe('투호놀이 서버 판정', () => {
  it('동시에 던져도 점수가 정확하다', async () => {
    const { users, roomId } = await makeRoom('tuho', 3);
    await call(users[0], { op: 'startGame', roomId });
    // 준비 시간 건너뛰기
    const s0 = await state(roomId);
    await db().ref(`gameStates/${roomId}`).update({ startAt: Date.now() - 1000, endAt: Date.now() + 60000 });
    expect(s0.kind).toBe('tuho');
    const hitsExpected: Record<string, number> = {};
    await Promise.all(
      users.map(async (u, k) => {
        let hits = 0;
        for (let i = 0; i < 10; i++) {
          const r = await call(u, { op: 'action', roomId, actionId: aid(), type: 'throw', index: i, angle: 45, power: 0.3 + 0.05 * k + 0.01 * i });
          if (r.hit) hits++;
        }
        hitsExpected[u.uid] = hits;
        await expectErr(call(u, { op: 'action', roomId, actionId: aid(), type: 'throw', index: 10, angle: 45, power: 0.4 }), /모두|끝났어요|놀이 중이 아니에요/);
      }),
    );
    const s = await state(roomId);
    expect(s.finished).toBe(true);
    for (const u of users) expect(s.per[u.uid].score).toBe(hitsExpected[u.uid]);
    const res = (await db().ref(`results/${roomId}`).get()).val();
    expect(res.rows).toHaveLength(3);
  });

  it('제한 시간이 지나면 끝난다', async () => {
    const { users, roomId } = await makeRoom('tuho', 2);
    await call(users[0], { op: 'startGame', roomId });
    let out = await call(users[1], { op: 'tick', roomId });
    expect(out.done).not.toContain('timeup');
    await db().ref(`gameStates/${roomId}`).update({ startAt: Date.now() - 100000, endAt: Date.now() - 1000 });
    out = await call(users[1], { op: 'tick', roomId });
    expect(out.done).toContain('timeup');
    expect((await room(roomId)).status).toBe('finished');
  });
});

describe('산가지놀이 서버 판정', () => {
  it('틀린 답 거절, 맞은 답 인정, 넘기기, 순위', async () => {
    const { users, roomId } = await makeRoom('sangaji', 2);
    await call(users[0], { op: 'startGame', roomId });
    await db().ref(`gameStates/${roomId}`).update({ startAt: Date.now() - 1000 });
    const s = await state(roomId);
    const ids: string[] = Object.values(s.puzzleIds);
    expect(ids).toHaveLength(3);
    const p0 = puzzleById(ids[0])!;
    await expectErr(call(users[0], { op: 'action', roomId, actionId: aid(), type: 'submit', index: 0, sticks: p0.initial }), /정답/);
    for (let i = 0; i < 3; i++) {
      const sol = solve(puzzleById(ids[i])!, 1).solutions[0];
      await call(users[0], { op: 'action', roomId, actionId: aid(), type: 'submit', index: i, sticks: sol });
    }
    await call(users[1], { op: 'action', roomId, actionId: aid(), type: 'skip', index: 0 });
    await expectErr(call(users[1], { op: 'action', roomId, actionId: aid(), type: 'skip', index: 0 }), /이미/);
    const sol1 = solve(puzzleById(ids[1])!, 1).solutions[0];
    await call(users[1], { op: 'action', roomId, actionId: aid(), type: 'submit', index: 1, sticks: sol1 });
    await call(users[1], { op: 'action', roomId, actionId: aid(), type: 'skip', index: 2 });
    const fin = await state(roomId);
    expect(fin.finished).toBe(true);
    expect(fin.per[users[0].uid].solved).toBe(3);
    const res = (await db().ref(`results/${roomId}`).get()).val();
    expect(res.rows[0].uid).toBe(users[0].uid);
  });
});

describe('정리', () => {
  it('오래된 방은 정리된다', async () => {
    const { roomId } = await makeRoom('tuho', 2);
    await db().ref(`rooms/${roomId}/updatedAt`).set(Date.now() - 4 * 3600_000);
    const { cleanupOldRooms } = await import('../../server/gameApi');
    const n = await cleanupOldRooms(50);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(await room(roomId)).toBeNull();
    expect((await db().ref(`players/${roomId}`).get()).val()).toBeNull();
  });
});
