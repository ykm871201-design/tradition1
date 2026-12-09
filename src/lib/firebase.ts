/** Firebase (익명 인증 + Realtime Database) 초기화 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, connectAuthEmulator, type Auth, type User } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, type Database } from 'firebase/database';

const env = import.meta.env;
const useEmulator = env.VITE_USE_EMULATOR === 'true';
const projectId = env.VITE_FIREBASE_PROJECT_ID || 'demo-tradition';

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'demo-key',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`,
  projectId,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const onlineConfigured = useEmulator || !!env.VITE_FIREBASE_API_KEY;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let database: Database | null = null;

function init() {
  if (app) return;
  app = initializeApp(config);
  auth = getAuth(app);
  database = getDatabase(app);
  if (useEmulator) {
    const host = env.VITE_EMULATOR_HOST || location.hostname || '127.0.0.1';
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(database, host, 9000);
  }
}

export function getDb(): Database {
  init();
  return database!;
}

export function getFirebaseAuth(): Auth {
  init();
  return auth!;
}

let pending: Promise<User> | null = null;

/** 회원가입 없이 익명으로 로그인 (같은 기기·브라우저에서는 같은 사용자로 유지) */
export function ensureUser(): Promise<User> {
  init();
  if (auth!.currentUser) return Promise.resolve(auth!.currentUser);
  if (!pending) {
    pending = (async () => {
      await auth!.authStateReady();
      if (auth!.currentUser) return auth!.currentUser;
      const cred = await signInAnonymously(auth!);
      return cred.user;
    })().finally(() => {
      pending = null;
    });
  }
  return pending;
}
