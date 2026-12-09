/** 선생님: 놀이를 골라 수업 방 만들기 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GAME_IDS, GAME_META, ROOM_TTL_MS, type GameId } from '../../shared/rooms';
import { GameArt } from '../components/GameArt';
import { TopBar } from '../components/ui';
import { HOWTO } from '../content/howto';
import { callApi } from '../lib/api';
import { ensureUser } from '../lib/firebase';
import { onlineConfigured } from '../lib/config';
import { getSaved, save } from '../lib/storage';
import { play } from '../lib/sound';

export default function TeacherHome() {
  const nav = useNavigate();
  const [busy, setBusy] = useState<GameId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saved = getSaved().lastRoom;
  const last = saved?.teacher && saved.classId && Date.now() - saved.at < ROOM_TTL_MS ? saved : null;

  useEffect(() => {
    if (onlineConfigured) ensureUser().catch(() => undefined);
  }, []);

  const create = async (game: GameId) => {
    setError(null);
    setBusy(game);
    play('click');
    try {
      const out = await callApi<{ classId: string }>({ op: 'createClass', game });
      save({ lastRoom: { classId: out.classId, teacher: true, game, at: Date.now() } });
      nav(`/class/${out.classId}`);
    } catch (e: any) {
      play('wrong');
      setError(e.message ?? '문제가 생겼어요.');
    } finally {
      setBusy(null);
    }
  };

  if (!onlineConfigured)
    return (
      <div className="page">
        <TopBar title="선생님 메뉴" />
        <div className="setup-card">
          <h2>온라인 기능이 아직 준비되지 않았어요</h2>
          <p>Firebase 설정이 끝나면 수업 방을 만들 수 있어요.</p>
        </div>
      </div>
    );

  return (
    <div className="page">
      <TopBar title="선생님 메뉴" />
      <div className="setup-card wide teacher-home">
        <h2>👩‍🏫 수업 방 만들기</h2>
        <ol className="teacher-steps">
          <li>
            <b>1</b> 오늘 할 놀이를 골라요.
          </li>
          <li>
            <b>2</b> 화면의 QR코드를 보여 주면 학생들이 별명을 쓰고 들어와요.
          </li>
          <li>
            <b>3</b> ‘랜덤으로 모둠 짓기’로 상대를 섞어요.
          </li>
          <li>
            <b>4</b> ‘모두 시작!’을 누르면 모든 모둠이 한꺼번에 시작해요.
          </li>
        </ol>
        {last && (
          <div className="resume-card">
            <span>🔔 만들어 둔 {GAME_META[last.game as GameId]?.name ?? ''} 수업 방이 있어요.</span>
            <button className="btn primary" onClick={() => nav(`/class/${last.classId}`)}>
              수업 방으로 돌아가기
            </button>
          </div>
        )}
        <div className="teacher-games">
          {GAME_IDS.map((g) => (
            <button key={g} className={`game-card g-${g}`} disabled={!!busy} onClick={() => create(g)}>
              <div className="card-art">
                <GameArt game={g} />
              </div>
              <h2>{busy === g ? '만드는 중…' : GAME_META[g].name}</h2>
              <p>{HOWTO[g].tagline}</p>
            </button>
          ))}
        </div>
        {error && <p className="error-text">⚠️ {error}</p>}
        <p className="small">
          수업 방은 만든 기기(브라우저)에서만 조종할 수 있어요. 학생 실명은 받지 않고 별명과 캐릭터만 써요. 3시간 동안 쓰지 않으면 자동으로 지워져요.
        </p>
      </div>
    </div>
  );
}
