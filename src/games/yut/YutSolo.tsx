/** 윷놀이 - 컴퓨터와 대결 */
import { useEffect, useState } from 'react';
import { createYut, randomSticks, yutAiChoose, yutMove, yutThrow, type YutState } from '../../../shared/yut';
import { YutView } from './YutView';
import { TopBar } from '../../components/ui';
import { ResultScreen } from '../../components/ResultScreen';
import { getSaved } from '../../lib/storage';
import { DONE } from '../../../shared/yut';

export default function YutSolo() {
  const saved = getSaved();
  const [pieceCount, setPieceCount] = useState<2 | 4 | null>(null);
  const [state, setState] = useState<YutState | null>(null);
  const [showResult, setShowResult] = useState(false);
  const myName = saved.name || '나';

  const start = (n: 2 | 4) => {
    setPieceCount(n);
    const s = createYut(['me', 'cpu'], { team: false, pieceCount: n });
    setState(s);
    setShowResult(false);
  };

  // 컴퓨터 차례
  useEffect(() => {
    if (!state || state.finished || state.turn !== 1) return;
    const t = setTimeout(() => {
      setState((s) => {
        if (!s || s.finished || s.turn !== 1) return s;
        if (s.throwsLeft > 0) return yutThrow(s, randomSticks(Math.random));
        const o = yutAiChoose(s);
        return o ? yutMove(s, o.piece, o.value) : s;
      });
    }, state.throwsLeft > 0 ? 1300 : 2200);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    if (state?.finished) {
      const t = setTimeout(() => setShowResult(true), 1800);
      return () => clearTimeout(t);
    }
  }, [state?.finished]);

  if (!state || !pieceCount) {
    return (
      <div className="page">
        <TopBar title="윷놀이 · 컴퓨터와 대결" game="yut" />
        <div className="setup-card">
          <h2>말을 몇 개로 할까요?</h2>
          <div className="choice-row">
            <button className="choice big" onClick={() => start(2)}>
              <span className="choice-emoji">⚡</span>
              <b>빠른 놀이</b>
              <small>말 2개 · 10분 정도</small>
            </button>
            <button className="choice big" onClick={() => start(4)}>
              <span className="choice-emoji">🐎</span>
              <b>일반 놀이</b>
              <small>말 4개 · 20분 정도</small>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const done = (side: number) => state.pieces[side].filter((p) => p === DONE).length;
  return (
    <div className="page">
      <TopBar title="윷놀이 · 컴퓨터와 대결" game="yut" onRestart={() => start(pieceCount)} />
      <YutView
        state={state}
        names={[myName, '컴퓨터']}
        avatars={[saved.avatar, 2]}
        mySide={0}
        myTurn={state.turn === 0 && !state.finished}
        onThrow={() => setState((s) => (s ? yutThrow(s, randomSticks(Math.random)) : s))}
        onMove={(piece, value) => setState((s) => (s ? yutMove(s, piece, value) : s))}
        turnLabel={state.turn === 0 ? '내 차례' : '컴퓨터 차례'}
      />
      {showResult && (
        <ResultScreen
          title={state.winnerSide === 0 ? `${myName} 승리!` : '컴퓨터 승리! 다음엔 이길 수 있어요'}
          rows={[
            { uid: 'me', name: myName, avatar: saved.avatar, rank: state.winnerSide === 0 ? 1 : 2, score: `도착 ${done(0)}/${pieceCount}` },
            { uid: 'cpu', name: '컴퓨터', avatar: 2, rank: state.winnerSide === 1 ? 1 : 2, score: `도착 ${done(1)}/${pieceCount}` },
          ].sort((a, b) => a.rank - b.rank)}
          myUid="me"
          rematchLabel="다시 하기"
          onRematch={() => start(pieceCount)}
        />
      )}
    </div>
  );
}
