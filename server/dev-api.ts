/** 개발용 API 서버: Vercel Functions 와 같은 처리 함수를 로컬에서 실행한다. (npm run dev:api) */
import http from 'node:http';
import { handleGameRequest, HttpError, cleanupOldRooms } from './gameApi.js';

const port = Number(process.env.API_PORT ?? 8787);

http
  .createServer(async (req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    if (req.url?.startsWith('/api/cleanup')) {
      send(200, { ok: true, removed: await cleanupOldRooms(200) });
      return;
    }
    if (!req.url?.startsWith('/api/game') || req.method !== 'POST') return send(404, { error: 'not found' });
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const auth = req.headers.authorization ?? '';
    let body: unknown;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return send(400, { error: '요청 형식이 올바르지 않아요.' });
    }
    try {
      const out = await handleGameRequest(body, auth.startsWith('Bearer ') ? auth.slice(7) : undefined);
      send(200, out);
    } catch (e: any) {
      const status = e instanceof HttpError ? e.status : e?.status ?? 500;
      if (status >= 500) console.error(e);
      send(status, { error: e.message });
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`API 서버: http://127.0.0.1:${port}`));
