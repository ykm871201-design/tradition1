import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cleanupOldRooms } from '../server/gameApi.js';

/**
 * Vercel Cron 이 하루 한 번 부른다.
 * CRON_SECRET 이 설정되지 않았으면 아무도 부를 수 없다 (fail-closed).
 * Vercel 은 CRON_SECRET 환경변수가 있으면 Cron 요청에 Authorization: Bearer <값> 을 붙인다.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    if (!secret) console.error('CRON_SECRET 이 설정되지 않아 정리 요청을 거절했어요.');
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  try {
    const removed = await cleanupOldRooms(200);
    res.status(200).json({ ok: true, removed });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'cleanup failed' });
  }
}
