import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { GAME_IDS, GAME_META, type GameId } from '../../shared/rooms';
import { GameArt } from '../components/GameArt';
import { HowToModal, TopBar } from '../components/ui';
import { HOWTO } from '../content/howto';
import { play } from '../lib/sound';
import { onlineConfigured } from '../lib/config';

const SOLO_LABEL: Record<GameId, [string, string]> = {
  yut: ['혼자 하기', '컴퓨터와 대결'],
  gonu: ['혼자 하기', '컴퓨터와 대결'],
  tuho: ['혼자 하기', '점수 도전'],
  sangaji: ['혼자 하기', '퍼즐 15문제'],
};
const ONLINE_LABEL: Record<GameId, string> = {
  yut: '2~4명 개인전 · 2대2 팀전',
  gonu: '2명이 대결',
  tuho: '2~4명 점수 대결',
  sangaji: '2~4명 퍼즐 속도 대결',
};

export default function GameMenu() {
  const { game } = useParams();
  const nav = useNavigate();
  const [howto, setHowto] = useState(false);
  if (!GAME_IDS.includes(game as GameId)) return <Navigate to="/" replace />;
  const g = game as GameId;
  return (
    <div className="page">
      <TopBar title={GAME_META[g].name} game={g} />
      <div className="menu-card">
        <div className="menu-art">
          <GameArt game={g} />
        </div>
        <p className="menu-desc">{HOWTO[g].what}</p>
        <div className="mode-buttons">
          <button
            className="mode-btn solo"
            onClick={() => {
              play('click');
              nav(`/play/${g}/solo`);
            }}
          >
            <span className="mode-emoji">🙋</span>
            <b>{SOLO_LABEL[g][0]}</b>
            <small>{SOLO_LABEL[g][1]}</small>
          </button>
          <button
            className="mode-btn online"
            onClick={() => {
              play('click');
              nav(`/play/${g}/online`);
            }}
            disabled={!onlineConfigured}
          >
            <span className="mode-emoji">🤝</span>
            <b>친구와 대결</b>
            <small>{onlineConfigured ? ONLINE_LABEL[g] : '서버 설정이 필요해요'}</small>
          </button>
        </div>
        <button className="btn" onClick={() => setHowto(true)}>
          📜 놀이 방법 보기
        </button>
      </div>
      {howto && <HowToModal game={g} onClose={() => setHowto(false)} />}
    </div>
  );
}
