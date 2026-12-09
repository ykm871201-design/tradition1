/** 친구와 대결: 방 만들기 / 방 참가하기 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GAME_IDS, GAME_META, cleanName, type GameId } from '../../shared/rooms';
import { TopBar } from '../components/ui';
import { ProfilePicker } from '../components/ProfilePicker';
import { getSaved, save } from '../lib/storage';
import { callApi } from '../lib/api';
import { ensureUser } from '../lib/firebase';
import { onlineConfigured } from '../lib/config';
import { play } from '../lib/sound';

export default function OnlineEntry() {
  const { game } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const g = GAME_IDS.includes(game as GameId) ? (game as GameId) : null;
  const saved = getSaved();
  const [mode, setMode] = useState<'create' | 'join'>(g && !params.get('code') ? 'create' : 'join');
  const [name, setName] = useState(saved.name);
  const [avatar, setAvatar] = useState(saved.avatar);
  const [code, setCode] = useState((params.get('code') ?? '').replace(/\D/g, '').slice(0, 4));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 미리 익명 로그인 (화면이 빨리 넘어가도록)
    if (onlineConfigured) ensureUser().catch(() => undefined);
  }, []);

  const submit = async () => {
    setError(null);
    const n = cleanName(name);
    if (!n) return setError('닉네임을 입력해 주세요.');
    if (mode === 'join' && !/^\d{4}$/.test(code)) return setError('참여 코드 숫자 4자리를 입력해 주세요.');
    save({ name: n, avatar });
    setBusy(true);
    play('click');
    try {
      const out =
        mode === 'create'
          ? await callApi<{ roomId: string }>({ op: 'createRoom', game: g, name: n, avatar })
          : await callApi<{ roomId: string }>({ op: 'joinRoom', code, name: n, avatar });
      nav(`/room/${out.roomId}`, { replace: true });
    } catch (e: any) {
      play('wrong');
      setError(e.message ?? '문제가 생겼어요.');
    } finally {
      setBusy(false);
    }
  };

  if (!onlineConfigured) {
    return (
      <div className="page">
        <TopBar title="친구와 대결" />
        <div className="setup-card">
          <h2>아직 친구와 대결 기능이 준비되지 않았어요</h2>
          <p>선생님께 Firebase 설정을 부탁해 주세요. 혼자 하기는 지금 바로 할 수 있어요!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <TopBar title={g ? `${GAME_META[g].name} · 친구와 대결` : '친구 방에 들어가기'} game={g ?? undefined} />
      <div className="setup-card">
        {g && (
          <div className="tabs">
            <button className={'tab' + (mode === 'create' ? ' on' : '')} onClick={() => setMode('create')}>
              🏠 방 만들기
            </button>
            <button className={'tab' + (mode === 'join' ? ' on' : '')} onClick={() => setMode('join')}>
              🚪 방 참가하기
            </button>
          </div>
        )}
        {mode === 'join' && (
          <label className="field">
            <span className="field-label">참여 코드 (숫자 4자리)</span>
            <input
              className="code-input"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={code}
              placeholder="0000"
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoComplete="off"
            />
          </label>
        )}
        <ProfilePicker name={name} avatar={avatar} onName={setName} onAvatar={setAvatar} />
        {error && <p className="error-text">⚠️ {error}</p>}
        <button className="btn primary huge" onClick={submit} disabled={busy}>
          {busy ? '잠깐만요…' : mode === 'create' ? '방 만들기!' : '들어가기!'}
        </button>
      </div>
    </div>
  );
}
