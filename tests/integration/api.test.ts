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

describe('선생님 수업 방', () => {
  const cls = async (id: string) => (await db().ref(`classes/${id}`).get()).val();
  const member = async (id: string, uid: string) => (await db().ref(`classMembers/${id}/${uid}`).get()).val();

  it('QR 코드로 들어오고, 랜덤 모둠, 한꺼번에 시작, 결과가 선생님 화면에 모인다', async () => {
    const teacher = await anonUser();
    const { classId, code } = await call(teacher, { op: 'createClass', game: 'tuho', groupSize: 4 });
    expect(code).toMatch(/^\d{4}$/);
    const students = await Promise.all(Array.from({ length: 10 }, () => anonUser()));
    // 30명이 한꺼번에 QR을 찍는 상황처럼 동시에 들어온다
    const joined = await Promise.all(students.map((s, i) => call(s, { op: 'joinRoom', code, name: `학생${i}`, avatar: i % 8 })));
    expect(joined.every((j) => j.classId === classId)).toBe(true);
    expect(Object.keys((await db().ref(`classMembers/${classId}`).get()).val())).toHaveLength(10);

    // 학생은 선생님 기능을 쓸 수 없다
    await expectErr(call(students[0], { op: 'shuffleClass', classId }), /선생님만/);
    await expectErr(call(students[0], { op: 'startClass', classId }), /선생님만/);
    await expectErr(call(teacher, { op: 'startClass', classId }), /모둠을 지어/);

    await call(teacher, { op: 'shuffleClass', classId });
    let c = await cls(classId);
    expect(c.status).toBe('grouped');
    expect(c.groups.map((g: any) => g.members.length).sort()).toEqual([3, 3, 4]);

    const out = await call(teacher, { op: 'startClass', classId });
    expect(out.rooms).toBe(3);
    c = await cls(classId);
    expect(c.status).toBe('playing');
    for (const g of c.groups) {
      const r = await room(g.roomId);
      expect(r.status).toBe('playing');
      expect(r.classId).toBe(classId);
      for (const m of g.members) expect((await member(classId, m.uid)).assign).toMatchObject({ round: c.round, roomId: g.roomId });
    }
    // 모둠 방은 학생이 다시 시작·대기실로 바꿀 수 없다
    const g0 = c.groups[0];
    const s0 = students.find((s) => s.uid === g0.members[0].uid)!;
    await expectErr(call(s0, { op: 'startGame', roomId: g0.roomId, restart: true }), /선생님/);
    await expectErr(call(s0, { op: 'rematch', roomId: g0.roomId }), /선생님/);

    // 첫 모둠이 놀이를 끝내면 선생님 화면에 결과가 올라간다
    await db().ref(`gameStates/${g0.roomId}`).update({ startAt: Date.now() - 1000 });
    for (const m of g0.members) {
      const s = students.find((x) => x.uid === m.uid)!;
      for (let i = 0; i < 10; i++) await call(s, { op: 'action', roomId: g0.roomId, actionId: aid(), type: 'throw', index: i, angle: 45, power: 0.5 });
    }
    c = await cls(classId);
    expect(c.groups[0].status).toBe('finished');
    expect(c.groups[0].title).toMatch(/1등/);
    expect(c.groups[0].rows).toHaveLength(g0.members.length);

    // 놀이 중에 새로 온 학생은 다음 판을 기다린다
    const late = await anonUser();
    await call(late, { op: 'joinRoom', code, name: '늦은친구', avatar: 0 });
    expect((await member(classId, late.uid)).assign ?? null).toBeNull();

    // 같은 모둠으로 새 판: 이전 방은 닫힌다
    const oldRoom = c.groups[1].roomId;
    await call(teacher, { op: 'startClass', classId });
    expect((await room(oldRoom)).status).toBe('closed');
    const c2 = await cls(classId);
    expect(c2.round).toBe(c.round + 1);
    expect(c2.groups[1].roomId).not.toBe(oldRoom);
    const s1 = students.find((s) => s.uid === c.groups[1].members[0].uid)!;
    await expectErr(call(s1, { op: 'action', roomId: oldRoom, actionId: aid(), type: 'throw', index: 0, angle: 45, power: 0.5 }), /놀이 중이 아니에요/);

    // 멈추기: 학생 배정이 지워지고 대기 화면으로
    await call(teacher, { op: 'stopClass', classId });
    const c3 = await cls(classId);
    expect(c3.status).toBe('grouped');
    expect((await member(classId, s1.uid)).assign ?? null).toBeNull();
    expect((await room(c2.groups[1].roomId)).status).toBe('closed');

    // 다시 섞으면 늦게 온 친구도 들어간다
    await call(teacher, { op: 'shuffleClass', classId });
    const c4 = await cls(classId);
    expect(c4.groups.flatMap((g: any) => g.members.map((m: any) => m.uid))).toContain(late.uid);

    // 내보내기
    await call(teacher, { op: 'kickMember', classId, uid: late.uid });
    expect(await member(classId, late.uid)).toBeNull();
    expect((await cls(classId)).groups.flatMap((g: any) => g.members.map((m: any) => m.uid))).not.toContain(late.uid);

    // 수업 끝내기: 수업 방과 코드가 지워진다
    await call(teacher, { op: 'endClass', classId });
    expect(await cls(classId)).toBeNull();
    await expectErr(call(late, { op: 'joinRoom', code, name: '늦은친구', avatar: 0 }), /코드/);
  });

  it('고누는 2명씩 짝, 홀수면 1명은 컴퓨터와 연습', async () => {
    const teacher = await anonUser();
    const { classId, code } = await call(teacher, { op: 'createClass', game: 'gonu', settings: { gonuVariant: 'hobak' } });
    const students = await Promise.all(Array.from({ length: 5 }, () => anonUser()));
    for (const [i, s] of students.entries()) await call(s, { op: 'joinRoom', code, name: `학생${i}`, avatar: 1 });
    await call(teacher, { op: 'shuffleClass', classId });
    await call(teacher, { op: 'startClass', classId });
    const c = await cls(classId);
    expect(c.groups.filter((g: any) => g.roomId)).toHaveLength(2);
    const solo = c.groups.find((g: any) => g.solo);
    expect(solo.members).toHaveLength(1);
    expect((await member(classId, solo.members[0].uid)).assign).toMatchObject({ solo: true });
    const st = await state(c.groups[0].roomId);
    expect(st.variant).toBe('hobak');
  });

  it('윷놀이 팀전 설정과 모둠 인원 바꾸기', async () => {
    const teacher = await anonUser();
    const { classId, code } = await call(teacher, { op: 'createClass', game: 'yut' });
    const students = await Promise.all(Array.from({ length: 6 }, () => anonUser()));
    await Promise.all(students.map((s, i) => call(s, { op: 'joinRoom', code, name: `학생${i}`, avatar: 2 })));
    await call(teacher, { op: 'updateClass', classId, settings: { yutTeam: true, yutPieces: 4 } });
    await call(teacher, { op: 'shuffleClass', classId });
    await call(teacher, { op: 'startClass', classId });
    const c = await cls(classId);
    const teamG = c.groups.find((g: any) => g.team);
    expect(teamG.members).toHaveLength(4);
    const st = await state(teamG.roomId);
    expect(st.team).toBe(true);
    expect(st.pieces[0]).toHaveLength(4);
    await expectErr(call(teacher, { op: 'updateClass', classId, groupSize: 3 }), /멈춘 뒤/);
  });
});

/* ------------------------------------------------------------------ */
/* 코드 리뷰 회귀 테스트 */

describe('수업 방 회귀', () => {
  const cls = async (id: string) => (await db().ref(`classes/${id}`).get()).val();
  const members = async (id: string) => (await db().ref(`classMembers/${id}`).get()).val() ?? {};

  /** 선생님 + 학생 n명으로 수업을 만들고 모둠까지 짓는다 */
  async function makeClass(game: string, n: number, extra: any = {}) {
    const teacher = await anonUser();
    const { classId, code } = await call(teacher, { op: 'createClass', game, ...extra });
    const students = await Promise.all(Array.from({ length: n }, () => anonUser()));
    for (const [i, s] of students.entries()) await call(s, { op: 'joinRoom', code, name: `학생${i}`, avatar: 1 });
    await call(teacher, { op: 'shuffleClass', classId });
    return { teacher, classId, code, students };
  }

  it('모둠 방에 한 번도 들어오지 않은 학생의 차례는 시간이 지나면 넘어간다', async () => {
    const { teacher, classId, students } = await makeClass('gonu', 2);
    await call(teacher, { op: 'startClass', classId });
    const roomId = (await cls(classId)).groups[0].roomId;
    // 모둠 방이 만들어질 때 '아직 접속하지 않음' 으로 표시된다
    const ps = (await db().ref(`players/${roomId}`).get()).val();
    for (const p of Object.values<any>(ps)) expect(p.presence).toMatchObject({ online: false });
    const st = await state(roomId);
    const turnUid = st.players[st.turn];
    const other = students.find((s) => s.uid !== turnUid)!;
    // 차례인 학생은 끝내 접속하지 않았고 40초가 넘게 지났다
    await db().ref(`players/${roomId}/${turnUid}/presence/lastSeen`).set(Date.now() - 60_000);
    const out = await call(other, { op: 'tick', roomId });
    expect(out.done).toContain('forfeit');
    expect((await state(roomId)).finished).toBe(true);
    expect((await cls(classId)).groups[0].status).toBe('finished');
  });

  it('혼자 남은 연습 모둠의 학생을 내보낸 뒤에도 모두 멈추기가 된다', async () => {
    const { teacher, classId } = await makeClass('gonu', 3);
    await call(teacher, { op: 'startClass', classId });
    const solo = (await cls(classId)).groups.find((g: any) => g.solo);
    await call(teacher, { op: 'kickMember', classId, uid: solo.members[0].uid });
    await call(teacher, { op: 'stopClass', classId });
    const c = await cls(classId);
    expect(c.status).toBe('grouped');
    // 빈 모둠은 멈출 때 정리된다
    expect(c.groups).toHaveLength(1);
    expect(c.groups[0].members).toHaveLength(2);
  });

  it('고누 모둠에서 학생을 내보내도 선생님 화면의 결과가 남는다', async () => {
    const { teacher, classId, students } = await makeClass('gonu', 2);
    await call(teacher, { op: 'startClass', classId });
    const g0 = (await cls(classId)).groups[0];
    const kicked = g0.members[0].uid;
    await call(teacher, { op: 'kickMember', classId, uid: kicked });
    expect((await room(g0.roomId)).status).toBe('finished');
    const g = (await cls(classId)).groups[0];
    expect(g.status).toBe('finished');
    expect(g.rows).toHaveLength(2);
    expect(g.title).toMatch(/승리/);
    expect(g.members.map((m: any) => m.uid)).toEqual([students.find((s) => s.uid !== kicked)!.uid]);
  });

  it('투호·산가지에서 지금 모둠 인원을 다시 골라도 오류가 나지 않는다', async () => {
    for (const game of ['tuho', 'sangaji']) {
      const teacher = await anonUser();
      const { classId } = await call(teacher, { op: 'createClass', game });
      expect((await cls(classId)).settings ?? null).toBeNull(); // 빈 설정은 Firebase 에 남지 않는다
      const out = await call(teacher, { op: 'updateClass', classId, groupSize: 4 });
      expect(out.regrouped).toBe(false);
      expect((await call(teacher, { op: 'updateClass', classId, groupSize: 3 })).regrouped).toBe(true);
    }
  });

  it('정원이 1자리 남았을 때 동시에 들어오면 1명만 들어온다', async () => {
    const teacher = await anonUser();
    const { classId, code } = await call(teacher, { op: 'createClass', game: 'tuho' });
    const now = Date.now();
    const seed: Record<string, unknown> = {};
    for (let i = 0; i < 39; i++) seed[`seed${String(i).padStart(4, '0')}`] = { name: `미리${i}`, avatar: 0, joinedAt: now + i, presence: { online: true, lastSeen: now } };
    await db().ref(`classMembers/${classId}`).set(seed);
    const late = await Promise.all(Array.from({ length: 6 }, () => anonUser()));
    const res = await Promise.allSettled(late.map((u, i) => call(u, { op: 'joinRoom', code, name: `동시${i}`, avatar: 1 })));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of res) if (r.status === 'rejected') expect(String(r.reason?.message)).toMatch(/가득/);
    expect(Object.keys(await members(classId))).toHaveLength(40);
    // 이미 들어온 학생은 정원이 차도 다시 들어올 수 있고, 인원이 늘지 않는다
    const winner = late[res.findIndex((r) => r.status === 'fulfilled')];
    expect((await call(winner, { op: 'joinRoom', code, name: '다시', avatar: 2 })).rejoined).toBe(true);
    expect(Object.keys(await members(classId))).toHaveLength(40);
  });

  it('내보내기는 올바른 학생 정보만 받는다', async () => {
    const { teacher, classId, students } = await makeClass('tuho', 2);
    for (const uid of ['', 'a/b', '../x', 'x'.repeat(200)]) await expectErr(call(teacher, { op: 'kickMember', classId, uid }), /올바르지/);
    expect(Object.keys(await members(classId))).toHaveLength(2);
    await expectErr(call(students[0], { op: 'kickMember', classId, uid: students[1].uid }), /선생님만/);
  });

  it('모둠 방의 학생이 모두 나가면 모둠이 끝나고, 멈춰도 지워진 방이 다시 생기지 않는다', async () => {
    const { teacher, classId, students } = await makeClass('tuho', 2, { groupSize: 2 });
    await call(teacher, { op: 'startClass', classId });
    const g0 = (await cls(classId)).groups[0];
    for (const m of g0.members) await call(teacher, { op: 'kickMember', classId, uid: m.uid });
    expect(await room(g0.roomId)).toBeNull();
    const g = (await cls(classId)).groups[0];
    expect(g.status).toBe('finished');
    await call(teacher, { op: 'stopClass', classId });
    expect(await room(g0.roomId)).toBeNull();
    expect(students).toHaveLength(2);
  });

  it('수업을 끝내면 모둠 방의 놀이 정보도 지워진다', async () => {
    const { teacher, classId } = await makeClass('tuho', 2, { groupSize: 2 });
    await call(teacher, { op: 'startClass', classId });
    const roomId = (await cls(classId)).groups[0].roomId;
    await call(teacher, { op: 'endClass', classId });
    expect(await room(roomId)).toBeNull();
    expect(await state(roomId)).toBeNull();
    expect((await db().ref(`players/${roomId}`).get()).val()).toBeNull();
  });

});

describe('입력값 검증', () => {
  it('투호 각도·힘, 윷 말 번호가 숫자가 아니면 거절', async () => {
    const t = await makeRoom('tuho', 2);
    await call(t.users[0], { op: 'startGame', roomId: t.roomId });
    await db().ref(`gameStates/${t.roomId}`).update({ startAt: Date.now() - 1000 });
    await expectErr(call(t.users[0], { op: 'action', roomId: t.roomId, actionId: aid(), type: 'throw', index: 0, angle: 'x', power: 0.5 }), /올바르지/);
    expect((await state(t.roomId)).per[t.users[0].uid].thrown).toBe(0);

    const y = await makeRoom('yut', 2);
    await call(y.users[0], { op: 'startGame', roomId: y.roomId });
    const s = await state(y.roomId);
    const mover = y.users.find((u) => u.uid === s.players[s.turn])!;
    await call(mover, { op: 'action', roomId: y.roomId, actionId: aid(), type: 'throw', v: s.v });
    const s2 = normalizeYut(await state(y.roomId));
    if (s2.throwsLeft === 0 && s2.pending.length) {
      for (const piece of [0.5, 'x', -1, 99])
        await expectErr(call(mover, { op: 'action', roomId: y.roomId, actionId: aid(), type: 'move', piece, value: s2.pending[0] }), /말/);
    }
  });
});
