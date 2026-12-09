import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GAME_IDS, GAME_META, ROOM_TTL_MS } from '../../shared/rooms';
import { GameArt } from '../components/GameArt';
import { HOWTO } from '../content/howto';
import { SoundButton } from '../components/ui';
import { getSaved, save } from '../lib/storage';
import { play } from '../lib/sound';
import { Avatar } from '../components/Avatar';

export default function Home() {
  const nav = useNavigate();
  const loc = useLocation();
  const [last, setLast] = useState(getSaved().lastRoom ?? null);
  useEffect(() => {
    if (last && Date.now() - last.at > ROOM_TTL_MS) {
      save({ lastRoom: null });
      setLast(null);
    }
  }, [last]);
  useEffect(() => {
    if (loc.hash === '#games') document.getElementById('games')?.scrollIntoView({ behavior: 'smooth' });
  }, [loc.hash]);

  return (
    <div className="page home">
      <header className="hero">
        <div className="roof" aria-hidden />
        <div className="hero-inner">
          <div className="hero-chars" aria-hidden>
            <Avatar id={0} size={70} />
            <Avatar id={1} size={70} />
          </div>
          <div>
            <h1 className="logo">우리 전통놀이터</h1>
            <p className="hero-sub">친구와 함께 옛날 놀이를 해 봐요!</p>
          </div>
          <div className="hero-right">
            <SoundButton />
          </div>
        </div>
        <div className="dancheong" aria-hidden />
      </header>

      {last && (
        <div className="resume-card">
          <span>
            🔔 {last.teacher ? '만들어 둔' : '하던'} {GAME_META[last.game as keyof typeof GAME_META]?.name ?? '놀이'} {last.classId ? '수업 방' : '방'}이 있어요.
          </span>
          <button className="btn primary" onClick={() => nav(last.classId ? `/class/${last.classId}` : `/room/${last.roomId}`)}>
            {last.teacher ? '선생님 화면으로' : '방으로 돌아가기'}
          </button>
          <button
            className="btn small"
            onClick={() => {
              save({ lastRoom: null });
              setLast(null);
            }}
          >
            닫기
          </button>
        </div>
      )}

      <main className="game-grid" id="games">
        {GAME_IDS.map((g) => (
          <button
            key={g}
            className={`game-card g-${g}`}
            onClick={() => {
              play('click');
              nav(`/play/${g}`);
            }}
          >
            <div className="card-art">
              <GameArt game={g} />
            </div>
            <h2>{GAME_META[g].name}</h2>
            <p>{HOWTO[g].tagline}</p>
          </button>
        ))}
      </main>
      <div className="home-actions">
        <button className="btn primary big" onClick={() => nav('/join')}>
          🔢 참여 코드로 선생님 방 들어가기
        </button>
        <button className="btn teacher-btn" onClick={() => nav('/teacher')}>
          👩‍🏫 선생님: 수업 방 만들기
        </button>
      </div>
      <footer className="home-foot">회원가입 없이 바로 놀 수 있어요 · 이름, 전화번호 같은 개인정보는 모으지 않아요</footer>
    </div>
  );
}
