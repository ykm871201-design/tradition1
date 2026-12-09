/** Firebase Realtime Database 보안 규칙 테스트 (Emulator 필요) */
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { ref, get, set, update, serverTimestamp } from 'firebase/database';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules',
    database: { rules: readFileSync('database.rules.json', 'utf8'), host: '127.0.0.1', port: 9000 },
  });
});
afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await set(ref(ctx.database(), '/'), {
      roomCodes: { '1234': { roomId: 'room1', at: 1 } },
      rooms: { room1: { code: '1234', game: 'yut', hostUid: 'alice', status: 'playing' } },
      players: { room1: { alice: { name: '앨리스', avatar: 0, joinedAt: 1 }, bob: { name: '밥', avatar: 1, joinedAt: 2 } } },
      gameStates: { room1: { kind: 'yut', v: 1, turn: 0 } },
      results: { room1: { title: 'x' } },
      gameActions: { room1: { a1: { uid: 'alice' } } },
    });
  });
});

const dbOf = (uid?: string) => (uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database());

describe('읽기 권한', () => {
  it('로그인하지 않으면 아무것도 읽을 수 없다', async () => {
    const d = dbOf();
    await assertFails(get(ref(d, 'rooms/room1')));
    await assertFails(get(ref(d, 'gameStates/room1')));
    await assertFails(get(ref(d, 'players/room1')));
  });
  it('방 참가자만 방 정보를 읽는다', async () => {
    await assertSucceeds(get(ref(dbOf('alice'), 'rooms/room1')));
    await assertSucceeds(get(ref(dbOf('bob'), 'gameStates/room1')));
    await assertSucceeds(get(ref(dbOf('bob'), 'players/room1')));
    await assertSucceeds(get(ref(dbOf('bob'), 'results/room1')));
    await assertFails(get(ref(dbOf('mallory'), 'rooms/room1')));
    await assertFails(get(ref(dbOf('mallory'), 'gameStates/room1')));
    await assertFails(get(ref(dbOf('mallory'), 'players/room1')));
    await assertFails(get(ref(dbOf('mallory'), 'results/room1')));
  });
  it('방 목록·참여 코드·행동 기록은 누구도 통째로 읽을 수 없다', async () => {
    await assertFails(get(ref(dbOf('alice'), 'rooms')));
    await assertFails(get(ref(dbOf('alice'), 'roomCodes')));
    await assertFails(get(ref(dbOf('alice'), 'roomCodes/1234')));
    await assertFails(get(ref(dbOf('alice'), 'gameActions/room1')));
  });
});

describe('쓰기 권한', () => {
  it('게임 상태·점수·방 정보는 학생이 직접 바꿀 수 없다', async () => {
    const d = dbOf('alice');
    await assertFails(set(ref(d, 'gameStates/room1/turn'), 1));
    await assertFails(update(ref(d, 'rooms/room1'), { hostUid: 'alice', status: 'finished' }));
    await assertFails(set(ref(d, 'results/room1'), { title: '내가 이김' }));
    await assertFails(set(ref(d, 'players/room1/alice/name'), '바뀐이름'));
    await assertFails(set(ref(d, 'players/room1/bob'), null));
    await assertFails(set(ref(d, 'roomCodes/5555'), { roomId: 'x', at: 1 }));
    await assertFails(set(ref(d, 'gameActions/room1/zz'), { uid: 'alice' }));
    await assertFails(set(ref(d, 'rooms/newroom'), { hostUid: 'alice' }));
  });
  it('자기 접속 상태만 쓸 수 있다', async () => {
    await assertSucceeds(set(ref(dbOf('alice'), 'players/room1/alice/presence'), { online: true, lastSeen: serverTimestamp() }));
    await assertFails(set(ref(dbOf('alice'), 'players/room1/bob/presence'), { online: false, lastSeen: serverTimestamp() }));
    await assertFails(set(ref(dbOf('mallory'), 'players/room1/mallory/presence'), { online: true, lastSeen: serverTimestamp() }));
    await assertFails(set(ref(dbOf('alice'), 'players/room1/alice/presence'), { online: 'yes', lastSeen: serverTimestamp() }));
    await assertFails(set(ref(dbOf('alice'), 'players/room1/alice/presence'), { online: true, lastSeen: serverTimestamp(), score: 100 }));
    await assertFails(set(ref(dbOf('alice'), 'players/room1/alice/presence'), { online: true, lastSeen: Date.now() + 3600_000 }));
    await assertFails(set(ref(dbOf('alice'), 'players/room1/alice/presence'), null));
  });
});

describe('선생님 수업 방', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await update(ref(ctx.database(), '/'), {
        'classes/c1': { code: '5678', game: 'tuho', teacherUid: 'teacher', status: 'gathering', round: 0, updatedAt: 1 },
        'classMembers/c1/alice': { name: '앨리스', avatar: 0, joinedAt: 1 },
        'classMembers/c1/bob': { name: '밥', avatar: 1, joinedAt: 2 },
      });
    });
  });
  it('선생님과 그 수업 학생만 수업 정보를 읽는다', async () => {
    await assertSucceeds(get(ref(dbOf('teacher'), 'classes/c1')));
    await assertSucceeds(get(ref(dbOf('alice'), 'classes/c1')));
    await assertFails(get(ref(dbOf('mallory'), 'classes/c1')));
    await assertFails(get(ref(dbOf('alice'), 'classes')));
  });
  it('학생 명단은 선생님만, 학생은 자기 정보만 읽는다', async () => {
    await assertSucceeds(get(ref(dbOf('teacher'), 'classMembers/c1')));
    await assertFails(get(ref(dbOf('alice'), 'classMembers/c1')));
    await assertSucceeds(get(ref(dbOf('alice'), 'classMembers/c1/alice')));
    await assertFails(get(ref(dbOf('alice'), 'classMembers/c1/bob')));
  });
  it('학생은 자기 접속 상태만 쓰고, 수업·배정은 못 바꾼다', async () => {
    const d = dbOf('alice');
    await assertSucceeds(set(ref(d, 'classMembers/c1/alice/presence'), { online: true, lastSeen: serverTimestamp() }));
    await assertFails(set(ref(d, 'classMembers/c1/bob/presence'), { online: false, lastSeen: 1 }));
    await assertFails(set(ref(d, 'classMembers/c1/alice/assign'), { round: 1, group: 0, roomId: 'x' }));
    await assertFails(set(ref(d, 'classMembers/c1/alice/name'), '바꿈'));
    await assertFails(set(ref(d, 'classes/c1/status'), 'playing'));
    await assertFails(set(ref(dbOf('teacher'), 'classes/c1/status'), 'playing'));
    await assertFails(set(ref(dbOf('mallory'), 'classMembers/c1/mallory/presence'), { online: true, lastSeen: 1 }));
  });
});
