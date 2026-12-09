// @vitest-environment jsdom
/**
 * 친구와 투호 (TuhoOnline) 화면 회귀 테스트
 * - 응답이 늦을 때 연속으로 던져도 화살 번호가 서버와 어긋나지 않는다
 * - 요청이 실패하면 보낸 화살 수를 되돌려 같은 번호로 다시 던질 수 있다
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createTuho, TUHO_ARROWS } from '../../shared/tuho';
import type { Player, Room } from '../../shared/rooms';

const callApi = vi.fn();
vi.mock('../../src/lib/api', () => ({
  callApi: (body: unknown) => callApi(body),
  newActionId: () => 'a' + Math.random().toString(16).slice(2, 14),
}));
vi.mock('../../src/lib/sound', () => ({ play: () => undefined }));
vi.mock('../../src/pages/Lobby', () => ({ isOnlineNow: () => true }));
vi.mock('../../src/games/sangaji/SangajiSolo', () => ({ LEVEL_NAMES: [] }));
// 캔버스 애니메이션 대신: 던지기 버튼과 '화살이 떨어짐' 버튼만 둔다 (진짜 TuhoField 와 같은 조건으로 막힌다)
vi.mock('../../src/games/tuho/TuhoField', async () => {
  const { createElement } = await import('react');
  return {
    TuhoField: (p: any) =>
      createElement(
        'div',
        null,
        createElement('button', {
          'data-testid': 'throw',
          disabled: p.disabled || p.arrowsLeft <= 0,
          onClick: () => p.onThrow({ angle: 45, power: 0.5 }, { outcome: 'short', hit: false, tEnd: 1, endX: 0, endY: 0 }),
        }),
        createElement('button', { 'data-testid': 'land', onClick: () => p.onLanded?.({}) }),
      ),
  };
});

const { TuhoOnline } = await import('../../src/games/online');

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function deferred<T = unknown>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

const room = { code: '1234', game: 'tuho', hostUid: 'me', status: 'playing', maxPlayers: 2, settings: {}, createdAt: 0, updatedAt: 0, gameNo: 1 } as Room;
const players: Record<string, Player> = {
  me: { name: '나', avatar: 0, joinedAt: 1 },
  you: { name: '친구', avatar: 1, joinedAt: 2 },
};

let host: HTMLDivElement;
let root: Root;
let raw: any;
const onError = vi.fn();

/** 서버 상태(구독으로 받은 값)를 바꿔 다시 그린다 */
function serverThrown(n: number) {
  raw = structuredClone(raw);
  raw.per.me.thrown = n;
  raw.v++;
  render();
}
function render() {
  act(() => root.render(<TuhoOnline roomId="room1" room={room} players={players} uid="me" raw={raw} now={Date.now()} onError={onError} />));
}
const btn = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => btn(id).click());
const sentIndexes = () => callApi.mock.calls.map((c) => (c[0] as any).index);
const settle = () => act(async () => undefined);

beforeEach(() => {
  callApi.mockReset();
  onError.mockReset();
  raw = { ...createTuho(['me', 'you'], Date.now() - 10_000), v: 1, gameNo: 1, updatedAt: 0 };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('친구와 투호: 화살 번호', () => {
  it('응답이 늦는 동안에는 다음 화살을 막고, 응답 뒤에는 이어서 10개를 모두 던진다', async () => {
    for (let i = 0; i < TUHO_ARROWS; i++) {
      const d = deferred();
      callApi.mockImplementationOnce(() => d.promise);
      click('throw');
      expect(sentIndexes()).toHaveLength(i + 1);
      expect(sentIndexes()[i]).toBe(i);
      click('land'); // 애니메이션이 끝났지만 아직 응답이 없다
      expect(btn('throw').disabled).toBe(true);
      click('throw'); // 눌러도 보내지 않는다
      expect(sentIndexes()).toHaveLength(i + 1);
      await act(async () => d.resolve({ ok: true, v: raw.v + 1, hit: false }));
      // 구독 값이 응답보다 늦게 올 때(짝수)와 먼저 올 때(홀수) 모두 번호가 맞아야 한다
      if (i % 2 === 1) serverThrown(i + 1);
      expect(btn('throw').disabled).toBe(i === TUHO_ARROWS - 1);
      if (i % 2 === 0) serverThrown(i + 1);
    }
    expect(sentIndexes()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(btn('throw').disabled).toBe(true);
    expect(onError).not.toHaveBeenCalled();
  });

  it('요청이 실패하면 같은 번호로 다시 던질 수 있다', async () => {
    callApi.mockRejectedValueOnce(new Error('서버와 연결이 잘 안 돼요.'));
    click('throw');
    click('land');
    await settle();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(btn('throw').disabled).toBe(false);
    callApi.mockResolvedValueOnce({ ok: true, hit: true });
    click('throw');
    expect(sentIndexes()).toEqual([0, 0]);
    await settle();
    serverThrown(1);
    click('land');
    callApi.mockResolvedValueOnce({ ok: true, hit: false });
    click('throw');
    expect(sentIndexes()).toEqual([0, 0, 1]);
  });

  it('응답만 사라지고 서버는 처리했다면 서버 값을 따라 다음 번호로 간다', async () => {
    callApi.mockRejectedValueOnce(new Error('인터넷 연결을 확인해 주세요.'));
    click('throw');
    click('land');
    await settle();
    serverThrown(1); // 실제로는 처리되어 구독으로 thrown=1 이 들어온다
    callApi.mockResolvedValueOnce({ ok: true });
    click('throw');
    expect(sentIndexes()).toEqual([0, 1]);
  });
});
