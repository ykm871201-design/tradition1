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
          <defs>
            <linearGradient id="gonuWood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f2d59f" />
              <stop offset="52%" stopColor="#e6c07f" />
              <stop offset="100%" stopColor="#d4a55c" />
            </linearGradient>
            <radialGradient id="gonuWell" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#9edcf9" />
              <stop offset="65%" stopColor="#4f9ece" />
              <stop offset="100%" stopColor="#2c6f9c" />
            </radialGradient>
            <radialGradient id="stone0" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#7aa9f5" />
              <stop offset="62%" stopColor="#3c6bc4" />
              <stop offset="100%" stopColor="#204082" />
            </radialGradient>
            <radialGradient id="stone1" cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#f88276" />
              <stop offset="62%" stopColor="#d1453b" />
              <stop offset="100%" stopColor="#8c231c" />
            </radialGradient>
          </defs>
          <rect x={4} y={4} width={W - 8} height={H - 8} rx={24} fill="url(#gonuWood)" stroke="#7a4c21" strokeWidth={7} />
          <rect x={14} y={14} width={W - 28} height={H - 28} rx={16} fill="none" stroke="#c3934f" strokeWidth={2.2} strokeDasharray="7 5" opacity={0.85} />
          {b.arcs.map(([a, c], i) => (
            <g key={'a' + i}>
              <path d={arcPath(a, c)} fill="none" stroke="#fae6be" strokeWidth={9} strokeLinecap="round" opacity={0.5} />
              <path d={arcPath(a, c)} fill="none" stroke="#6b3f17" strokeWidth={6} strokeLinecap="round" />
            </g>
          ))}
          {b.lines.map(([a, c], i) => {
            const [x1, y1] = pt(a);
            const [x2, y2] = pt(c);
            return (
              <g key={'l' + i}>
                <line x1={x1} y1={y1 + 1.5} x2={x2} y2={y2 + 1.5} stroke="#fae6be" strokeWidth={8.5} strokeLinecap="round" opacity={0.5} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6b3f17" strokeWidth={6} strokeLinecap="round" />
              </g>
            );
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
                  <circle cx={wx} cy={wy + 3} r={36} fill="rgba(75,45,15,.2)" />
                  <circle cx={wx} cy={wy} r={35} fill="#c4b9a5" stroke="#6f6556" strokeWidth={4} />
                  <circle cx={wx} cy={wy} r={26} fill="url(#gonuWell)" stroke="#35688c" strokeWidth={3.5} />
                  <circle cx={wx} cy={wy} r={16} fill="none" stroke="rgba(225,247,255,.45)" strokeWidth={2} />
                  <path d={`M${wx - 13} ${wy - 2} q6.5 -6 13 0 t13 0`} stroke="#e2f6ff" strokeWidth={2.8} fill="none" strokeLinecap="round" />
                  <path d={`M${wx - 8} ${wy + 7} q4 -4 8 0 t8 0`} stroke="#e2f6ff" strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.8} />
                  <text x={wx} y={wy + 58} textAnchor="middle" className="board-label">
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
              return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f2b632" strokeWidth={11} strokeLinecap="round" opacity={0.62} />;
            })()}
          {b.points.map((_, i) => {
            const [x, y] = pt(i);
            const isTarget = targets.includes(i);
            return (
              <g key={'p' + i} onClick={() => tap(i)} className={isTarget ? 'gonu-target clickable' : ''}>
                <circle cx={x} cy={y} r={34} fill="transparent" />
                <circle cx={x} cy={y} r={12} fill="#6b3f17" stroke="#f5dfa9" strokeWidth={2} />
                {isTarget && <circle cx={x} cy={y} r={26} className="target-ring" />}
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
                {can && <circle r={34} className="token-glow" />}
                <circle cx={2} cy={4} r={26} fill="rgba(55,30,10,.28)" />
                <circle r={26} className="stone-main" fill={c === 0 ? 'url(#stone0)' : 'url(#stone1)'} stroke="#fff" strokeWidth={4.5} />
                <circle r={17} fill="none" stroke="rgba(255,255,255,.45)" strokeWidth={2.5} />
                <ellipse cx={-7.5} cy={-9} rx={6.8} ry={4.6} fill="rgba(255,255,255,.48)" transform="rotate(-25 -7.5 -9)" />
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
