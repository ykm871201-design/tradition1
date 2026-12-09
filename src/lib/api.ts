/** 서버(Vercel Functions) 호출: Firebase ID 토큰을 함께 보낸다 */
import { ensureUser } from './firebase';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function newActionId(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return 'a' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 네트워크가 잠깐 끊겨도 같은 요청을 몇 번 다시 보낸다.
 * (게임 행동은 actionId 가 같아서 두 번 처리되지 않는다)
 */
export async function callApi<T = any>(body: Record<string, unknown>, retries = 2): Promise<T> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const user = await ensureUser();
      const token = await user.getIdToken(attempt > 0);
      const res = await fetch('/api/game', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.ok) return data as T;
      if (res.status >= 500 || res.status === 401) {
        lastErr = new ApiError(res.status, data?.error ?? '서버와 연결이 잘 안 돼요.');
      } else {
        throw new ApiError(res.status, data?.error ?? '요청을 처리하지 못했어요.');
      }
    } catch (e) {
      if (e instanceof ApiError && e.status < 500 && e.status !== 401) throw e;
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  if (lastErr instanceof ApiError) throw lastErr;
  throw new ApiError(0, '인터넷 연결을 확인해 주세요.');
}
