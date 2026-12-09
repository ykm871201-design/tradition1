import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cleanupOldRooms } from '../server/gameApi.js';

/** Vercel Cron 이 하루 한 번 부른다. CRON_SECRET 이 있으면 반드시 확인한다. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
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
