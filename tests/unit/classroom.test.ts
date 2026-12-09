import { describe, it, expect } from 'vitest';
import { makeGroups, normalizeClass } from '../../shared/classroom';
import { seededRandom } from '../../shared/random';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);
const sizes = (g: { members: string[] }[]) => g.map((x) => x.members.length).sort((a, b) => b - a);

describe('랜덤 모둠 짓기', () => {
  it('모든 학생이 정확히 한 번씩 들어간다', () => {
    for (let n = 2; n <= 33; n++) {
      for (const game of ['yut', 'gonu', 'tuho', 'sangaji'] as const) {
        for (const size of [2, 3, 4]) {
          const g = makeGroups(ids(n), game, size, false, seededRandom(n * 7 + size));
          const all = g.flatMap((x) => x.members).sort();
          expect(all).toEqual(ids(n).sort());
          for (const x of g) expect(x.members.length).toBeLessThanOrEqual(game === 'gonu' ? 2 : 4);
          // 고누 말고는 혼자 남는 학생이 없다
          if (game !== 'gonu') expect(g.every((x) => x.members.length >= 2)).toBe(true);
        }
      }
    }
  });
  it('고누는 2명씩, 홀수면 1명은 컴퓨터와 연습', () => {
    expect(sizes(makeGroups(ids(6), 'gonu', 2, false, seededRandom(1)))).toEqual([2, 2, 2]);
    const g = makeGroups(ids(7), 'gonu', 2, false, seededRandom(1));
    expect(sizes(g)).toEqual([2, 2, 2, 1]);
    expect(g.filter((x) => x.solo)).toHaveLength(1);
  });
  it('되도록 고르게 나눈다', () => {
    expect(sizes(makeGroups(ids(10), 'tuho', 4, false, seededRandom(2)))).toEqual([4, 3, 3]);
    expect(sizes(makeGroups(ids(5), 'yut', 2, false, seededRandom(2)))).toEqual([3, 2]);
    expect(sizes(makeGroups(ids(3), 'sangaji', 2, false, seededRandom(2)))).toEqual([3]);
    expect(sizes(makeGroups(ids(30), 'sangaji', 4, false, seededRandom(2)))).toEqual([4, 4, 4, 4, 4, 4, 3, 3]);
  });
  it('윷놀이 팀전은 4명씩, 남는 학생은 개인전 모둠', () => {
    const g = makeGroups(ids(9), 'yut', 4, true, seededRandom(3));
    expect(g.filter((x) => x.team).map((x) => x.members.length)).toEqual([4]);
    expect(sizes(g.filter((x) => !x.team))).toEqual([3, 2]);
    const g2 = makeGroups(ids(10), 'yut', 4, true, seededRandom(3));
    expect(g2.filter((x) => x.team)).toHaveLength(2);
    expect(sizes(g2.filter((x) => !x.team))).toEqual([2]);
  });
  it('섞을 때마다 모둠이 달라진다', () => {
    const a = makeGroups(ids(12), 'tuho', 4, false, seededRandom(10)).map((x) => x.members.join());
    const b = makeGroups(ids(12), 'tuho', 4, false, seededRandom(11)).map((x) => x.members.join());
    expect(a).not.toEqual(b);
  });
});

describe('수업 방 읽기 정규화', () => {
  it('Firebase 가 지운 빈 settings·빈 members 를 채우고 모둠 순서는 그대로 둔다', () => {
    const c = normalizeClass({
      code: '1234',
      game: 'tuho',
      teacherUid: 't',
      status: 'playing',
      groupSize: 4,
      round: 1,
      createdAt: 0,
      updatedAt: 0,
      groups: [{ status: 'playing', solo: true }, { status: 'playing', roomId: 'r1', members: [{ uid: 'a', name: 'A', avatar: 0 }] }],
    });
    expect(c.settings).toEqual({});
    expect(c.groups).toHaveLength(2);
    expect(c.groups![0].members).toEqual([]);
    expect(c.groups![1].roomId).toBe('r1');
    expect(c.groups![1].members.map((m) => m.uid)).toEqual(['a']);
    expect(JSON.stringify(c)).not.toContain('undefined');
    // 모둠이 없으면 groups 도 없다
    expect('groups' in normalizeClass({ game: 'yut', settings: { yutTeam: true } })).toBe(false);
  });
});
