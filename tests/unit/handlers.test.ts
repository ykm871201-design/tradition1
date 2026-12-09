/** Vercel 함수 입구 (api/*.ts): 인증·요청 형식 처리 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const cleanupOldRooms = vi.fn(async () => 3);
const handleGameRequest = vi.fn(async (body: any) => ({ ok: true, op: body.op }));
vi.mock('../../server/gameApi.js', () => ({
  cleanupOldRooms,
  handleGameRequest,
  HttpError: class HttpError extends Error {
    constructor(public status: number, message: string) {
      super(message);
    }
  },
}));

const { default: cleanup } = await import('../../api/cleanup');
const { default: game } = await import('../../api/game');

function mockRes() {
  const res: any = { statusCode: 0, body: undefined, headers: {} as Record<string, string> };
  res.status = (c: number) => ((res.statusCode = c), res);
  res.json = (b: unknown) => ((res.body = b), res);
  res.setHeader = (k: string, v: string) => ((res.headers[k] = v), res);
  return res;
}

describe('정리 Cron (api/cleanup)', () => {
  const saved = process.env.CRON_SECRET;
  beforeEach(() => {
    cleanupOldRooms.mockClear();
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = saved;
  });

  it('CRON_SECRET 이 없으면 누구도 부를 수 없다 (fail-closed)', async () => {
    delete process.env.CRON_SECRET;
    for (const authorization of [undefined, '', 'Bearer ', 'Bearer undefined']) {
      const res = mockRes();
      await cleanup({ headers: { authorization } } as any, res);
      expect(res.statusCode).toBe(401);
    }
    expect(cleanupOldRooms).not.toHaveBeenCalled();
  });

  it('비밀값이 맞을 때만 정리한다', async () => {
    process.env.CRON_SECRET = 's3cret';
    let res = mockRes();
    await cleanup({ headers: { authorization: 'Bearer nope' } } as any, res);
    expect(res.statusCode).toBe(401);
    res = mockRes();
    await cleanup({ headers: { authorization: 'Bearer s3cret' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, removed: 3 });
    expect(cleanupOldRooms).toHaveBeenCalledTimes(1);
  });
});

describe('게임 API 입구 (api/game)', () => {
  beforeEach(() => {
    handleGameRequest.mockClear();
  });

  it('잘못된 JSON 은 500 이 아니라 400', async () => {
    for (const body of ['{bad', '[1,2]', 'null', '7']) {
      const res = mockRes();
      await game({ method: 'POST', headers: {}, body } as any, res);
      expect(res.statusCode, body).toBe(400);
    }
    expect(handleGameRequest).not.toHaveBeenCalled();
  });

  it('올바른 요청은 처리하고, GET 은 405', async () => {
    let res = mockRes();
    await game({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: '{"op":"ping"}' } as any, res);
    expect(res.statusCode).toBe(200);
    expect(handleGameRequest).toHaveBeenCalledWith({ op: 'ping' }, 'tok');
    res = mockRes();
    await game({ method: 'POST', headers: {}, body: { op: 'ping' } } as any, res);
    expect(res.statusCode).toBe(200);
    res = mockRes();
    await game({ method: 'GET', headers: {} } as any, res);
    expect(res.statusCode).toBe(405);
  });
});
