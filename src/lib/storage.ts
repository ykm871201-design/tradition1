/** 기기에 저장하는 작은 정보 (개인정보 없음: 닉네임·캐릭터 번호·설정만) */
const KEY = 'jeontong-noriteo-v1';

interface Saved {
  name: string;
  avatar: number;
  sound: boolean;
  /** 하던 방: 일반 방이면 roomId, 선생님 수업 방이면 classId */
  lastRoom?: { roomId?: string; classId?: string; teacher?: boolean; game: string; at: number } | null;
  best?: Record<string, number>;
  cleared?: Record<string, boolean>;
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { name: '', avatar: 0, sound: true, ...JSON.parse(raw) };
  } catch {
    /* 저장소를 못 쓰는 환경 */
  }
  return { name: '', avatar: 0, sound: true };
}

let cache = load();

export function getSaved(): Saved {
  return cache;
}

export function save(patch: Partial<Saved>) {
  cache = { ...cache, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* 무시 */
  }
}
