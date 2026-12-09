/**
 * Firebase Admin SDK 초기화 (서버 전용)
 * 서비스 계정 비밀키는 서버 환경변수 FIREBASE_SERVICE_ACCOUNT 로만 받는다. (JSON 문자열 또는 base64)
 */
import { initializeApp, cert, getApps, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase, type Database } from 'firebase-admin/database';

let app: App | null = null;

function loadServiceAccount(): Record<string, string> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const json = JSON.parse(text);
  if (typeof json.private_key === 'string') json.private_key = json.private_key.replace(/\\n/g, '\n');
  return json;
}

export function adminApp(): App {
  if (app) return app;
  if (getApps().length) return (app = getApps()[0]);
  const emulatorHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  const sa = loadServiceAccount();
  const projectId = process.env.FIREBASE_PROJECT_ID || sa?.project_id || 'demo-tradition';
  const databaseURL =
    process.env.FIREBASE_DATABASE_URL ||
    (emulatorHost ? `http://${emulatorHost}?ns=${projectId}-default-rtdb` : `https://${projectId}-default-rtdb.firebaseio.com`);
  if (sa && !emulatorHost) {
    app = initializeApp({ credential: cert(sa as any), databaseURL, projectId });
  } else if (emulatorHost) {
    app = initializeApp({ projectId, databaseURL });
  } else {
    throw new Error('FIREBASE_SERVICE_ACCOUNT 환경변수가 설정되지 않았어요.');
  }
  return app;
}

export function db(): Database {
  return getDatabase(adminApp());
}

export async function verifyUser(idToken: string | undefined): Promise<string> {
  if (!idToken) throw Object.assign(new Error('로그인 정보가 없어요. 새로고침해 주세요.'), { status: 401 });
  try {
    const decoded = await getAuth(adminApp()).verifyIdToken(idToken);
    return decoded.uid;
  } catch {
    throw Object.assign(new Error('로그인 정보가 올바르지 않아요. 새로고침해 주세요.'), { status: 401 });
  }
}
