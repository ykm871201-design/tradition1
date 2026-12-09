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
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
    const out = await handleGameRequest(body, token);
    res.status(200).json(out);
  } catch (e: any) {
    const status = e instanceof HttpError ? e.status : typeof e?.status === 'number' ? e.status : 500;
    if (status >= 500) console.error(e);
    res.status(status).json({ error: status >= 500 ? '서버에 잠깐 문제가 생겼어요. 다시 해 보세요.' : e.message });
  }
}
