/** 투호놀이 - 혼자 점수 도전 */
import { useState } from 'react';
import { TUHO_ARROWS } from '../../../shared/tuho';
import { TuhoField } from './TuhoField';
import { TopBar } from '../../components/ui';
import { ResultScreen } from '../../components/ResultScreen';
import { getSaved, save } from '../../lib/storage';

export default function TuhoSolo() {
  const saved = getSaved();
  const myName = saved.name || '나';
  const [thrown, setThrown] = useState(0);
  const [score, setScore] = useState(0);
  const [landedCount, setLandedCount] = useState(0);
  const [round, setRound] = useState(0);
  const [best, setBest] = useState(saved.best?.tuho ?? 0);
  const finished = landedCount >= TUHO_ARROWS;

  const restart = () => {
    setThrown(0);
    setScore(0);
    setLandedCount(0);
    setRound((r) => r + 1);
  };

  return (
    <div className="page">
      <TopBar title="투호놀이 · 혼자 점수 도전" game="tuho" onRestart={restart} />
      <div className="tuho-layout">
        <div className="tuho-hud">
          <div className="hud-box">
            <span>점수</span>
            <b>{score}</b>
          </div>
          <div className="hud-box">
            <span>남은 화살</span>
            <b>{TUHO_ARROWS - thrown}</b>
            <div className="arrow-icons">
              {Array.from({ length: TUHO_ARROWS }, (_, i) => (
                <i key={i} className={i < thrown ? 'used' : ''} />
              ))}
            </div>
          </div>
          <div className="hud-box">
            <span>최고 기록</span>
            <b>{best}</b>
          </div>
        </div>
        <TuhoField
          key={round}
          arrowIndex={Math.min(thrown, TUHO_ARROWS - 1)}
          arrowsLeft={TUHO_ARROWS - thrown}
          inPot={score}
          avatar={saved.avatar}
          disabled={finished}
          onThrow={() => setThrown((t) => t + 1)}
          onLanded={(r) => {
            const ns = score + (r.hit ? 1 : 0);
            if (r.hit) setScore(ns);
            const lc = landedCount + 1;
            setLandedCount(lc);
            if (lc >= TUHO_ARROWS && ns > best) {
              setBest(ns);
              save({ best: { ...(getSaved().best ?? {}), tuho: ns } });
            }
          }}
        />
      </div>
      {finished && (
        <ResultScreen
          title={score >= 7 ? '투호 명인이에요!' : score >= 4 ? '아주 잘했어요!' : '좋은 연습이었어요!'}
          rows={[{ uid: 'me', name: myName, avatar: saved.avatar, rank: 1, score: `${score}점 / ${TUHO_ARROWS}` }]}
          myUid="me"
          rematchLabel="다시 도전"
          onRematch={restart}
        />
      )}
    </div>
  );
}
