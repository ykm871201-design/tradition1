/** 산가지놀이 - 혼자 퍼즐 풀기 */
import { useCallback, useState } from 'react';
import { PUZZLES, type PuzzleDef } from '../../../shared/sangaji';
import { SangajiPlayer } from './SangajiPlayer';
import { Confetti, Modal, Toast, TopBar, useFlash } from '../../components/ui';
import { getSaved, save } from '../../lib/storage';
import { play } from '../../lib/sound';

export const LEVEL_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' } as const;
const KIND_ICONS: Record<PuzzleDef['kind'], string> = { fish: '🐟', triangle: '🔺', square: '🟧', shape: '✨', equation: '➕' };

export default function SangajiSolo() {
  const [level, setLevel] = useState<'easy' | 'normal' | 'hard'>('easy');
  const [current, setCurrent] = useState<PuzzleDef | null>(null);
  const [round, setRound] = useState(0);
  const [cleared, setCleared] = useState<Record<string, boolean>>(getSaved().cleared ?? {});
  const [solved, setSolved] = useState(false);
  const { flash, show } = useFlash();

  const onSolved = useCallback(
    (_: string[]) => {
      if (!current) return;
      play('solve');
      setSolved(true);
      const next = { ...(getSaved().cleared ?? {}), [current.id]: true };
      save({ cleared: next });
      setCleared(next);
    },
    [current],
  );

  const open = (p: PuzzleDef) => {
    play('click');
    setCurrent(p);
    setSolved(false);
    setRound((r) => r + 1);
  };
  const nextPuzzle = () => {
    if (!current) return;
    const idx = PUZZLES.findIndex((p) => p.id === current.id);
    const next = PUZZLES[(idx + 1) % PUZZLES.length];
    setLevel(next.level);
    open(next);
  };

  if (!current) {
    return (
      <div className="page">
        <TopBar title="산가지놀이 · 혼자 퍼즐 풀기" game="sangaji" />
        <div className="setup-card wide">
          <h2>문제를 골라요</h2>
          <div className="tabs">
            {(['easy', 'normal', 'hard'] as const).map((lv) => (
              <button key={lv} className={'tab' + (level === lv ? ' on' : '')} onClick={() => setLevel(lv)}>
                {LEVEL_NAMES[lv]}
              </button>
            ))}
          </div>
          <div className="puzzle-grid">
            {PUZZLES.filter((p) => p.level === level).map((p, i) => (
              <button key={p.id} className={'puzzle-tile' + (cleared[p.id] ? ' cleared' : '')} onClick={() => open(p)}>
                <span className="pt-num">{i + 1}</span>
                <span className="pt-icon">{KIND_ICONS[p.kind]}</span>
                <b>{p.title}</b>
                <small>막대 {p.maxMoves}개 옮기기</small>
                {cleared[p.id] && <span className="pt-star">⭐</span>}
              </button>
            ))}
          </div>
          <p className="small center">
            푼 문제: {PUZZLES.filter((p) => cleared[p.id]).length} / {PUZZLES.length}
          </p>
        </div>
      </div>
    );
  }

  const idx = PUZZLES.filter((p) => p.level === current.level).findIndex((p) => p.id === current.id);
  return (
    <div className="page">
      <TopBar
        title={`산가지 · ${LEVEL_NAMES[current.level]} ${idx + 1}번`}
        game="sangaji"
        onRestart={() => {
          setSolved(false);
          setRound((r) => r + 1);
        }}
        extra={
          <button className="icon-btn" onClick={() => setCurrent(null)}>
            <span aria-hidden>🧩</span>
            <small>문제 목록</small>
          </button>
        }
      />
      <div className="sangaji-layout">
        <div className="question-card">
          <span className="q-kind">{KIND_ICONS[current.kind]}</span>
          <div>
            <h2>{current.title}</h2>
            <p>{current.question}</p>
          </div>
        </div>
        <SangajiPlayer key={round} puzzle={current} onSolved={onSolved} onMessage={show} showHint disabled={solved} />
      </div>
      <Toast text={flash?.text ?? null} kind={flash?.kind} />
      {solved && (
        <>
          <Confetti count={40} />
          <Modal>
            <div className="solved-pop">
              <div className="big-emoji">🎉</div>
              <h2>정답이에요!</h2>
              <p>막대를 잘 옮겼어요. 정말 똑똑해요!</p>
              <div className="row-btns">
                <button className="btn" onClick={() => setCurrent(null)}>
                  🧩 문제 목록
                </button>
                <button className="btn primary big" onClick={nextPuzzle}>
                  다음 문제 ▶
                </button>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
