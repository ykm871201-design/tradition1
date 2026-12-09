/** 고누놀이 - 컴퓨터와 대결 */
import { useEffect, useState } from 'react';
import { createGonu, gonuAiChoose, gonuMove, type GonuState, type GonuVariant } from '../../../shared/gonu';
import { GonuView } from './GonuView';
import { TopBar } from '../../components/ui';
import { ResultScreen } from '../../components/ResultScreen';
import { getSaved } from '../../lib/storage';

export function GonuVariantPicker({ onPick }: { onPick: (v: GonuVariant) => void }) {
  return (
    <div className="choice-row">
      <button className="choice big" onClick={() => onPick('umul')}>
        <span className="choice-emoji">💧</span>
        <b>우물고누</b>
        <small>쉬움 · 말 2개</small>
      </button>
      <button className="choice big" onClick={() => onPick('hobak')}>
        <span className="choice-emoji">🎃</span>
        <b>호박고누</b>
        <small>보통 · 말 3개</small>
      </button>
    </div>
  );
}

export default function GonuSolo() {
  const saved = getSaved();
  const myName = saved.name || '나';
  const [variant, setVariant] = useState<GonuVariant | null>(null);
  const [meFirst, setMeFirst] = useState(true);
  const [state, setState] = useState<GonuState | null>(null);
  const [showResult, setShowResult] = useState(false);

  // 자리 0 이 먼저 둔다. 내가 먼저면 나는 자리 0.
  const mySeat: 0 | 1 = meFirst ? 0 : 1;
  const cpuSeat = (1 - mySeat) as 0 | 1;

  const start = (v: GonuVariant, first: boolean) => {
    setVariant(v);
    setMeFirst(first);
    setState(createGonu(v, first ? ['me', 'cpu'] : ['cpu', 'me']));
    setShowResult(false);
  };

  useEffect(() => {
    if (!state || state.finished || state.turn !== cpuSeat) return;
    const t = setTimeout(() => {
      setState((s) => {
        if (!s || s.finished || s.turn !== cpuSeat) return s;
        const m = gonuAiChoose(s);
        return m ? gonuMove(s, m.from, m.to) : s;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [state, cpuSeat]);

  useEffect(() => {
    if (state?.finished) {
      const t = setTimeout(() => setShowResult(true), 1200);
      return () => clearTimeout(t);
    }
  }, [state?.finished]);

  if (!state || !variant) {
    return (
      <div className="page">
        <TopBar title="고누놀이 · 컴퓨터와 대결" game="gonu" />
        <div className="setup-card">
          <h2>어떤 고누를 할까요?</h2>
          <GonuVariantPicker onPick={(v) => start(v, true)} />
        </div>
      </div>
    );
  }

  const names = mySeat === 0 ? [myName, '컴퓨터'] : ['컴퓨터', myName];
  const avatars = mySeat === 0 ? [saved.avatar, 5] : [5, saved.avatar];
  const title = variant === 'umul' ? '우물고누' : '호박고누';
  return (
    <div className="page">
      <TopBar title={`${title} · 컴퓨터와 대결`} game="gonu" onRestart={() => start(variant, !meFirst)} />
      <GonuView
        state={state}
        names={names}
        avatars={avatars}
        mySeat={mySeat}
        myTurn={state.turn === mySeat && !state.finished}
        onMove={(f, t) => setState((s) => (s ? gonuMove(s, f, t) : s))}
      />
      {showResult && (
        <ResultScreen
          title={state.draw ? '비겼어요! 둘 다 잘했어요' : state.winner === mySeat ? `${myName} 승리!` : '컴퓨터 승리! 다시 도전해 봐요'}
          rows={[
            { uid: 'me', name: myName, avatar: saved.avatar, rank: state.draw || state.winner === mySeat ? 1 : 2, score: state.draw ? '비김' : state.winner === mySeat ? '이김' : '아쉬워요' },
            { uid: 'cpu', name: '컴퓨터', avatar: 5, rank: state.draw || state.winner === cpuSeat ? 1 : 2, score: state.draw ? '비김' : state.winner === cpuSeat ? '이김' : '아쉬워요' },
          ].sort((a, b) => a.rank - b.rank)}
          myUid="me"
          rematchLabel="다시 하기 (순서 바꾸기)"
          onRematch={() => start(variant, !meFirst)}
          extraButton={{ label: variant === 'umul' ? '🎃 호박고누 하기' : '💧 우물고누 하기', onClick: () => start(variant === 'umul' ? 'hobak' : 'umul', true) }}
        />
      )}
    </div>
  );
}
