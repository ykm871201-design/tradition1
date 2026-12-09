/** 고누놀이 화면 (혼자 하기·친구와 대결 공용) */
import { useEffect, useRef, useState } from 'react';
import { gonuBoard, legalMoves, type GonuState } from '../../../shared/gonu';
import { Avatar } from '../../components/Avatar';
import { play } from '../../lib/sound';

const SEAT_COLORS = ['#3c6bc4', '#d1453b'];
const SEAT_NAMES = ['파랑', '빨강'];
const K = 4;
const MG = 30;

export interface GonuViewProps {
  state: GonuState;
  names: string[]; // seat 순서
  avatars: number[];
  mySeat: 0 | 1 | null;
  myTurn: boolean;
  busy?: boolean;
  onMove: (from: number, to: number) => void;
}

export function GonuView({ state, names, avatars, mySeat, myTurn, busy, onMove }: GonuViewProps) {
  const b = gonuBoard(state.variant);
  const W = b.width * K + MG * 2;
  const H = b.height * K + MG * 2;
  const flip = mySeat === 1;
  const pt = (i: number): [number, number] => {
    const [x, y] = b.points[i];
    const px = MG + x * K;
    const py = MG + y * K;
    return flip ? [W - px, H - py] : [px, py];
  };
  const [sel, setSel] = useState<number | null>(null);
  const canAct = myTurn && !busy && !state.finished;
  const moves = canAct ? legalMoves(state) : [];
  const targets = sel === null ? [] : moves.filter((m) => m.from === sel).map((m) => m.to);
  useEffect(() => setSel(null), [state.seq]);

  const lastSeq = useRef(state.lastMove?.seq ?? -1);
  useEffect(() => {
    if (state.lastMove && state.lastMove.seq !== lastSeq.current) {
      lastSeq.current = state.lastMove.seq;
      play('place');
    }
  }, [state.lastMove]);
  const prevTurn = useRef(false);
  useEffect(() => {
    if (myTurn && !prevTurn.current && !state.finished) play('myTurn');
    prevTurn.current = myTurn;
  }, [myTurn, state.finished]);

  const { cx, cy, r } = b.circle;
  const ccx = flip ? W - (MG + cx * K) : MG + cx * K;
  const ccy = flip ? H - (MG + cy * K) : MG + cy * K;
  const R = r * K;
  const arcPath = (a: number, c: number) => {
    const [x1, y1] = pt(a);
    const [x2, y2] = pt(c);
    return `M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`;
  };

  const tap = (i: number) => {
    if (!canAct) return;
    if (state.cells[i] === state.turn) {
      if (moves.some((m) => m.from === i)) {
        setSel(i);
        play('click');
      } else {
        setSel(null);
        play('wrong');
      }
      return;
    }
    if (sel !== null && targets.includes(i)) {
      onMove(sel, i);
      setSel(null);
    }
  };

  const movableFrom = new Set(moves.map((m) => m.from));

  return (
    <div className="gonu-layout">
      <div className="board-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="gonu-board" role="img" aria-label={b.name + ' 판'}>
          <rect x={4} y={4} width={W - 8} height={H - 8} rx={22} fill="#e9c891" stroke="#8a5a2b" strokeWidth={6} />
          <rect x={14} y={14} width={W - 28} height={H - 28} rx={16} fill="none" stroke="#d6ae6e" strokeWidth={2} strokeDasharray="6 6" />
          {b.arcs.map(([a, c], i) => (
            <path key={'a' + i} d={arcPath(a, c)} fill="none" stroke="#6b3f17" strokeWidth={6} strokeLinecap="round" />
          ))}
          {b.lines.map(([a, c], i) => {
            const [x1, y1] = pt(a);
            const [x2, y2] = pt(c);
            return <line key={'l' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6b3f17" strokeWidth={6} strokeLinecap="round" />;
          })}
          {b.well &&
            (() => {
              // 우물: 지워진 호의 가운데
              const [x1, y1] = pt(b.well[0]);
              const [x2, y2] = pt(b.well[1]);
              const mx = (x1 + x2) / 2 - ccx;
              const my = (y1 + y2) / 2 - ccy;
              const len = Math.hypot(mx, my);
              const wx = ccx + (mx / len) * R;
              const wy = ccy + (my / len) * R;
              return (
                <g className="well">
                  <circle cx={wx} cy={wy} r={34} fill="#6fb6e0" stroke="#3a6f95" strokeWidth={5} />
                  <circle cx={wx} cy={wy} r={22} fill="#4b97c6" />
                  <path d={`M${wx - 12} ${wy} q6 -6 12 0 t12 0`} stroke="#d4efff" strokeWidth={3} fill="none" />
                  <text x={wx} y={wy + 56} textAnchor="middle" className="board-label">
                    우물
                  </text>
                </g>
              );
            })()}
          {b.homes &&
            b.homes.map((home, seat) => {
              const [x, y] = pt(home[1]);
              const mine = seat === (mySeat ?? 0);
              return (
                <text key={seat} x={x} y={y + (y > H / 2 ? 46 : -30)} textAnchor="middle" className="board-label">
                  {mine ? (mySeat === null ? `${SEAT_NAMES[seat]} 집` : '우리 집') : mySeat === null ? `${SEAT_NAMES[seat]} 집` : '상대 집'}
                </text>
              );
            })}
          {state.lastMove &&
            (() => {
              const [x1, y1] = pt(state.lastMove.from);
              const [x2, y2] = pt(state.lastMove.to);
              return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f2b632" strokeWidth={10} strokeLinecap="round" opacity={0.55} />;
            })()}
          {b.points.map((_, i) => {
            const [x, y] = pt(i);
            const isTarget = targets.includes(i);
            return (
              <g key={'p' + i} onClick={() => tap(i)} className={isTarget ? 'gonu-target clickable' : ''}>
                <circle cx={x} cy={y} r={30} fill="transparent" />
                <circle cx={x} cy={y} r={11} fill="#6b3f17" />
                {isTarget && <circle cx={x} cy={y} r={24} className="target-ring" />}
              </g>
            );
          })}
          {state.cells.map((c, i) => {
            if (c < 0) return null;
            const [x, y] = pt(i);
            const isSel = sel === i;
            const can = canAct && c === state.turn && movableFrom.has(i);
            return (
              <g key={'s' + i} className={'gonu-stone' + (can ? ' clickable glow' : '') + (isSel ? ' selected' : '')} onClick={() => tap(i)} style={{ transform: `translate(${x}px, ${y}px)` }}>
                {can && <circle r={33} className="token-glow" />}
                <circle r={26} fill={SEAT_COLORS[c]} stroke="#fff" strokeWidth={5} />
                <circle r={17} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={3} />
                <circle cx={-8} cy={-9} r={6} fill="rgba(255,255,255,.45)" />
              </g>
            );
          })}
        </svg>
      </div>
      <aside className="side-panel">
        <div className="players-list">
          {[0, 1].map((seat) => (
            <div key={seat} className={'player-card' + (state.turn === seat && !state.finished ? ' turn' : '')} style={{ borderColor: SEAT_COLORS[seat] }}>
              <div className="player-top">
                <Avatar id={avatars[seat] ?? 0} size={46} />
                <div className="player-name">
                  <span className="stone-dot" style={{ background: SEAT_COLORS[seat] }} />
                  <span>{names[seat]}</span>
                  {mySeat === seat && <em className="me-tag">나</em>}
                </div>
                {state.turn === seat && !state.finished && <span className="turn-arrow">◀ 차례</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="info-box">
          <p className="big-status">
            {state.finished
              ? state.reason
              : myTurn
                ? sel === null
                  ? '내 차례! 움직일 말을 눌러요'
                  : '초록색 점을 눌러 옮겨요'
                : mySeat === null
                  ? `${names[state.turn]} 차례`
                  : '친구가 생각하는 중이에요…'}
          </p>
          <p className="small">
            {state.moveCount}수 / 최대 {b.maxMoves}수
          </p>
          {state.variant === 'umul' && state.moveCount === 0 && <p className="small">첫 수에는 우물 옆의 말을 움직일 수 없어요.</p>}
          {state.variant === 'hobak' && <p className="small">집에서 나온 말은 다시 집으로 못 들어가요.</p>}
        </div>
      </aside>
    </div>
  );
}
