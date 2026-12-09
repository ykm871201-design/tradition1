/** 학생: 선생님 수업 방(또는 친구 방)에 참여 코드로 들어가기. QR코드는 /join?code=1234 로 연결된다. */
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { cleanName } from '../../shared/rooms';
import { TopBar } from '../components/ui';
import { ProfilePicker } from '../components/ProfilePicker';
import { getSaved, save } from '../lib/storage';
import { callApi } from '../lib/api';
import { ensureUser } from '../lib/firebase';
import { onlineConfigured } from '../lib/config';
import { play } from '../lib/sound';

export default function OnlineEntry() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const saved = getSaved();
  const [name, setName] = useState(saved.name);
  const [avatar, setAvatar] = useState(saved.avatar);
  const [code, setCode] = useState((params.get('code') ?? '').replace(/\D/g, '').slice(0, 4));
  const fromQr = /^\d{4}$/.test(params.get('code') ?? '');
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
    if (!/^\d{4}$/.test(code)) return setError('참여 코드 숫자 4자리를 입력해 주세요.');
    save({ name: n, avatar });
    setBusy(true);
    play('click');
    try {
      const out = await callApi<{ roomId?: string; classId?: string }>({ op: 'joinRoom', code, name: n, avatar });
      if (out.classId) nav(`/class/${out.classId}`, { replace: true });
      else nav(`/room/${out.roomId}`, { replace: true });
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
        <TopBar title="선생님 방 들어가기" />
        <div className="setup-card">
          <h2>아직 친구와 대결 기능이 준비되지 않았어요</h2>
          <p>혼자 하기는 지금 바로 할 수 있어요!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <TopBar title="선생님 방 들어가기" />
      <div className="setup-card">
        {fromQr ? (
          <p className="qr-welcome">
            📷 참여 코드 <b>{code}</b> 방이에요. 별명과 캐릭터를 고르고 들어가요!
          </p>
        ) : (
          <label className="field">
            <span className="field-label">참여 코드 (선생님 화면의 숫자 4자리)</span>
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
          {busy ? '잠깐만요…' : '들어가기!'}
        </button>
      </div>
    </div>
  );
}
