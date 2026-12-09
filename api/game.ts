import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleGameRequest, HttpError } from '../server/gameApi.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST 요청만 받아요.' });
    return;
  }
  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : undefined;
  let body: unknown;
  try {
    // 잘못된 JSON 은 서버 오류(500)가 아니라 잘못된 요청(400)이다
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {});
  } catch {
    res.status(400).json({ error: '요청 형식이 올바르지 않아요.' });
    return;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: '요청 형식이 올바르지 않아요.' });
    return;
  }
  try {
    const out = await handleGameRequest(body, token);
    res.status(200).json(out);
  } catch (e: any) {
    const status = e instanceof HttpError ? e.status : typeof e?.status === 'number' ? e.status : 500;
    if (status >= 500) console.error(e);
    res.status(status).json({ error: status >= 500 ? '서버에 잠깐 문제가 생겼어요. 다시 해 보세요.' : e.message });
  }
}
