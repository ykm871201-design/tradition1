/** 윷놀이 화면 (혼자 하기·친구와 대결 공용) */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DONE,
  WAIT,
  YUT_BIG_NODES,
  YUT_BOARD_LINES,
  YUT_NAMES,
  YUT_NODE_POS,
  yutMoveOptions,
  type YutMoveOption,
  type YutState,
} from '../../../shared/yut';
import { TEAM_NAMES } from '../../../shared/rooms';
import { YutStick } from '../../components/GameArt';
import { Avatar, AvatarArt } from '../../components/Avatar';
import { play } from '../../lib/sound';

export const SIDE_COLORS = ['#3c6bc4', '#d1453b', '#2f9a5b', '#e0a31b'];
export function sideColor(side: number) {
  return SIDE_COLORS[side % SIDE_COLORS.length];
}

const S = 4; // 0~100 좌표 → 화면 좌표 배율
const M = 34; // 여백
const P = (n: number): [number, number] => [M + YUT_NODE_POS[n][0] * S, M + YUT_NODE_POS[n][1] * S];

export interface YutViewProps {
  state: YutState;
  names: string[];
  avatars: number[];
  mySide: number | null;
  myTurn: boolean;
  busy?: boolean;
  onThrow: () => void;
  onMove: (piece: number, value: number) => void;
  turnLabel?: string;
}

interface MoveAnim {
  seq: number;
  side: number;
  pieces: number[];
  path: number[];
  from: number;
  step: number; // -1 = 출발 전
  captured: { side: number; pieces: number[] }[];
}

export function YutView({ state, names, avatars, mySide, myTurn, busy, onThrow, onMove, turnLabel }: YutViewProps) {
  /* ---------- 윷 던지기 연출 ---------- */
  const [rolling, setRolling] = useState(false);
  const [shownThrow, setShownThrow] = useState(state.lastThrow);
  const [bigResult, setBigResult] = useState<string | null>(null);
  const lastThrowSeq = useRef(state.lastThrow?.seq ?? -1);
  useEffect(() => {
    const lt = state.lastThrow;
    if (!lt || lt.seq === lastThrowSeq.current) return;
    lastThrowSeq.current = lt.seq;
    setRolling(true);
    play('throw');
    const t1 = setTimeout(() => {
      setRolling(false);
      setShownThrow(lt);
      setBigResult(YUT_NAMES[lt.value] + (lt.value >= 4 ? '!' : ''));
      play(lt.value >= 4 ? 'bonus' : 'yutResult');
    }, 750);
    const t2 = setTimeout(() => setBigResult(null), 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [state.lastThrow]);

  /* ---------- 말 이동 연출 ---------- */
  const [anim, setAnim] = useState<MoveAnim | null>(null);
  const [pop, setPop] = useState<{ text: string; node: number; key: number } | null>(null);
  const lastMoveSeq = useRef(state.lastMove?.seq ?? -1);
  useEffect(() => {
    const lm = state.lastMove;
    if (!lm || lm.seq === lastMoveSeq.current) return;
    lastMoveSeq.current = lm.seq;
    const a: MoveAnim = { seq: lm.seq, side: lm.side, pieces: lm.pieces, path: lm.path, from: lm.from, step: -1, captured: lm.captured };
    setAnim(a);
    let step = -1;
    const timer = setInterval(() => {
      step++;
      if (step >= lm.path.length) {
        clearInterval(timer);
        const dest = lm.path[lm.path.length - 1];
        const at = dest === DONE ? 0 : dest;
        if (lm.captured.length) {
          play('capture');
          setPop({ text: '잡았다!', node: at, key: lm.seq });
        } else if (dest === DONE) {
          play('arrive');
          setPop({ text: '도착!', node: 0, key: lm.seq });
        } else if (lm.stacked) {
          play('stack');
          setPop({ text: '업었다!', node: at, key: lm.seq });
        }
        setTimeout(() => setAnim((cur) => (cur?.seq === lm.seq ? null : cur)), 250);
        return;
      }
      if (lm.path[step] !== DONE) play('move');
      setAnim((cur) => (cur && cur.seq === lm.seq ? { ...cur, step } : cur));
    }, 230);
    return () => clearInterval(timer);
  }, [state.lastMove]);
  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => setPop(null), 1300);
    return () => clearTimeout(t);
  }, [pop]);

  /* ---------- 내 차례 알림 ---------- */
  const prevMyTurn = useRef(false);
  const [turnBanner, setTurnBanner] = useState(false);
  useEffect(() => {
    if (myTurn && !prevMyTurn.current && !state.finished) {
      play('myTurn');
      setTurnBanner(true);
      const t = setTimeout(() => setTurnBanner(false), 1600);
      prevMyTurn.current = myTurn;
      return () => clearTimeout(t);
    }
    prevMyTurn.current = myTurn;
  }, [myTurn, state.finished]);

  /* ---------- 표시할 말 위치 ---------- */
  const displayPieces = useMemo(() => {
    const disp = state.pieces.map((arr) => arr.slice());
    if (anim) {
      const cur = anim.step < 0 ? anim.from : anim.path[anim.step];
      for (const p of anim.pieces) disp[anim.side][p] = cur;
      const dest = anim.path[anim.path.length - 1];
      for (const c of anim.captured) for (const p of c.pieces) disp[c.side][p] = dest;
    }
    return disp;
  }, [state.pieces, anim]);

  /* ---------- 고르기 ---------- */
  const canMove = myTurn && !busy && !anim && !rolling && state.throwsLeft === 0 && state.pending.length > 0 && !state.finished;
  const canThrow = myTurn && !busy && !anim && !rolling && state.throwsLeft > 0 && !state.finished;
  const [value, setValue] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    setSelected(null);
    if (!state.pending.length) setValue(null);
    else if (value === null || !state.pending.includes(value)) setValue(state.pending[0]);
  }, [state.pending.join(','), state.turn, state.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const options: YutMoveOption[] = useMemo(() => (canMove ? yutMoveOptions(state).filter((o) => o.value === value) : []), [canMove, state, value]);
  const movable = new Set(options.map((o) => o.piece));
  const selOpt = options.find((o) => o.piece === selected) ?? null;
  const turnSide = state.sideOf[state.turn];
  const destXY = selOpt ? P(selOpt.dest === DONE ? 0 : selOpt.dest) : null;

  const pickPiece = (piece: number) => {
    if (!canMove) return;
    const side = turnSide;
    // 같은 칸(업힌 말)이면 대표 말로
    const pos = state.pieces[side][piece];
    const rep = options.find((o) => o.group.includes(piece) || (pos === WAIT && state.pieces[side][o.piece] === WAIT));
    if (!rep) return;
    play('click');
    if (selected === rep.piece) {
      onMove(rep.piece, rep.value);
      setSelected(null);
    } else setSelected(rep.piece);
  };

  /* ---------- 그리기 ---------- */
  const tokensAt = new Map<number, { side: number; pieces: number[] }[]>();
  displayPieces.forEach((arr, side) =>
    arr.forEach((pos, i) => {
      if (pos === WAIT || pos === DONE) return;
      const list = tokensAt.get(pos) ?? [];
      let g = list.find((x) => x.side === side);
      if (!g) {
        g = { side, pieces: [] };
        list.push(g);
      }
      g.pieces.push(i);
      tokensAt.set(pos, list);
    }),
  );

  const sideAvatar = (side: number) => {
    const idx = state.sideOf.indexOf(side);
    return avatars[idx] ?? 0;
  };
  const sideLabel = (side: number) => {
    if (state.team) return TEAM_NAMES[side];
    const idx = state.sideOf.indexOf(side);
    return names[idx] ?? '';
  };

  const token = (side: number, count: number, x: number, y: number, key: string, glow: boolean, onClick?: () => void) => (
    <g
      key={key}
      className={'yut-token' + (glow ? ' glow' : '') + (onClick ? ' clickable' : '')}
      style={{ transform: `translate(${x}px, ${y}px)` }}
      onClick={onClick}
    >
      {glow && <circle r={29} className="token-glow" />}
      <circle cx={1.5} cy={3.5} r={21} fill="rgba(55,30,10,.28)" />
      <circle r={21} fill={sideColor(side)} stroke="#fff" strokeWidth={4} />
      <circle r={17} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1.5} />
      <g transform="translate(-16 -16) scale(0.32)">
        <AvatarArt id={sideAvatar(side)} />
      </g>
      {count > 1 && (
        <g transform="translate(15 -15)">
          <circle r={11.5} fill="#fffdf6" stroke={sideColor(side)} strokeWidth={3} />
          <text textAnchor="middle" dy={5} fontSize={14} fontWeight={700} fill="#333">
            {count}
          </text>
        </g>
      )}
    </g>
  );

  return (
    <div className="yut-layout">
      <div className="board-wrap">
        <svg viewBox={`0 0 ${400 + M * 2} ${400 + M * 2 + 30}`} className="yut-board" role="img" aria-label="윷판">
          <defs>
            <pattern id="mat" width="14" height="14" patternUnits="userSpaceOnUse">
              <rect width="14" height="14" fill="#f3d9a4" />
              <path d="M0 7 H14 M7 0 V14" stroke="#e4c07a" strokeWidth={1.3} />
              <path d="M0 0 L14 14" stroke="#ecd095" strokeWidth={0.7} opacity={0.5} />
            </pattern>
            <linearGradient id="yutFrame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9c6632" />
              <stop offset="50%" stopColor="#7d4f22" />
              <stop offset="100%" stopColor="#5e3a17" />
            </linearGradient>
          </defs>
          <rect x={4} y={4} width={400 + M * 2 - 8} height={400 + M * 2 - 8} rx={24} fill="url(#mat)" stroke="url(#yutFrame)" strokeWidth={8} />
          <rect x={14} y={14} width={400 + M * 2 - 28} height={400 + M * 2 - 28} rx={16} fill="none" stroke="#c89652" strokeWidth={2.2} strokeDasharray="8 5" opacity={0.8} />
          {YUT_BOARD_LINES.map(([a, b], i) => {
            const [x1, y1] = P(a);
            const [x2, y2] = P(b);
            return (
              <g key={i}>
                <line x1={x1} y1={y1 + 1.5} x2={x2} y2={y2 + 1.5} stroke="#fae9c5" strokeWidth={6} strokeLinecap="round" opacity={0.6} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8f5f30" strokeWidth={4.2} strokeLinecap="round" />
              </g>
            );
          })}
          {selOpt &&
            selOpt.path.map((n, i) => {
              if (n === DONE) return null;
              const [x, y] = P(n);
              return <circle key={i} cx={x} cy={y} r={9.5} className="path-dot" style={{ animationDelay: `${i * 0.08}s` }} />;
            })}
          {YUT_NODE_POS.map((_, n) => {
            const [x, y] = P(n);
            const big = YUT_BIG_NODES.includes(n);
            const isCenter = n === 22;
            const isStart = n === 0;
            return (
              <g key={n}>
                <circle cx={x} cy={y + 2} r={big ? 21 : 13.5} fill="rgba(94,58,23,.16)" />
                <circle
                  cx={x}
                  cy={y}
                  r={big ? 20.5 : 13}
                  fill={isCenter ? '#fbe2a8' : isStart ? '#ffe9d6' : big ? '#fff3d6' : '#fffaf0'}
                  stroke={isCenter || isStart ? '#b84234' : '#8a5a2b'}
                  strokeWidth={big ? 4 : 3}
                />
                {big && <circle cx={x} cy={y} r={13} fill="none" stroke={isCenter || isStart ? '#e0917e' : '#d6b076'} strokeWidth={1.8} strokeDasharray="3 3" />}
                {isCenter && <circle cx={x} cy={y} r={5} fill="#d1453b" opacity={0.75} />}
                {isStart && (
                  <text x={x} y={y + 56} textAnchor="middle" className="board-label">
                    출발·도착
                  </text>
                )}
                {isCenter && (
                  <text x={x} y={y + 42} textAnchor="middle" className="board-label">
                    방
                  </text>
                )}
              </g>
            );
          })}
          {/* 도착 칸 표시 고리는 말 아래에 (잡을 말·업을 말이 보이게). 누르는 곳은 말 위에 따로 둔다 */}
          {destXY && <circle className="dest-ring" cx={destXY[0]} cy={destXY[1]} r={30} />}
          {[...tokensAt.entries()].flatMap(([node, groups]) =>
            groups.map((g, gi) => {
              const [x, y] = P(node);
              const off = groups.length > 1 ? (gi - (groups.length - 1) / 2) * 22 : 0;
              const isMine = g.side === turnSide && canMove;
              const glow = isMine && g.pieces.some((p) => movable.has(p) || options.some((o) => o.group.includes(p)));
              return token(g.side, g.pieces.length, x + off, y - off * 0.4, `n${node}s${g.side}`, glow, glow ? () => pickPiece(g.pieces[0]) : undefined);
            }),
          )}
          {selOpt && destXY && (
            // 말보다 나중에 그려 초록 동그라미 안 어디를 눌러도(그 칸의 상대 말 위라도) 움직인다
            <g className="dest-marker" onClick={() => onMove(selOpt.piece, selOpt.value)}>
              <circle cx={destXY[0]} cy={destXY[1]} r={32} fill="transparent" pointerEvents="all" />
              {/* 맨 윗줄이면 글자가 판 밖으로 나가므로 칸 아래에 쓴다 */}
              <text x={destXY[0]} y={destXY[1] - 38 >= 24 ? destXY[1] - 38 : destXY[1] + 56} textAnchor="middle">
                {selOpt.dest === DONE ? '도착!' : selOpt.captures ? '잡기!' : selOpt.stacks ? '업기!' : '여기!'}
              </text>
            </g>
          )}
          {pop && (
            <g key={pop.key} className="board-pop" style={{ transform: `translate(${P(pop.node)[0]}px, ${P(pop.node)[1]}px)` }}>
              <text textAnchor="middle" y={-30}>
                {pop.text}
              </text>
            </g>
          )}
        </svg>
        {bigResult && <div className="big-result">{bigResult}</div>}
        {turnBanner && <div className="turn-banner">내 차례예요!</div>}
      </div>

      <aside className="side-panel">
        <div className="players-list">
          {Array.from({ length: state.sideCount }, (_, side) => {
            const pieces = displayPieces[side];
            const waiting = pieces.map((p, i) => (p === WAIT ? i : -1)).filter((i) => i >= 0);
            const done = pieces.filter((p) => p === DONE).length;
            const members = state.players.map((_, i) => i).filter((i) => state.sideOf[i] === side);
            const isTurn = side === turnSide && !state.finished;
            const waitingGlow = isTurn && canMove && options.some((o) => o.from === WAIT);
            return (
              <div key={side} className={'player-card' + (isTurn ? ' turn' : '')} style={{ borderColor: sideColor(side) }}>
                <div className="player-top">
                  <div className="avatars">
                    {members.map((i) => (
                      <Avatar key={i} id={avatars[i] ?? 0} size={40} ring={i === state.turn && !state.finished ? sideColor(side) : undefined} />
                    ))}
                  </div>
                  <div className="player-name">
                    {state.team && <span className={`team-tag t${side}`}>{TEAM_NAMES[side]}</span>}
                    {members.map((i) => (
                      <span key={i} className={i === state.turn && !state.finished ? 'now' : ''}>
                        {names[i]}
                        {!state.active[i] && ' (나감)'}
                      </span>
                    ))}
                    {mySide === side && <em className="me-tag">나</em>}
                  </div>
                  {isTurn && <span className="turn-arrow">◀ 차례</span>}
                </div>
                <div className="tray">
                  <span className="tray-label">기다리는 말</span>
                  <svg viewBox={`0 0 ${Math.max(1, pieces.length) * 50} 50`} className="tray-svg" style={{ maxWidth: pieces.length * 50 }}>
                    {waiting.map((p, k) => token(side, 1, 25 + k * 48, 25, `w${p}`, waitingGlow && k === 0, waitingGlow && k === 0 ? () => pickPiece(p) : undefined))}
                  </svg>
                  <span className="done-count">
                    도착 <b>{done}</b>/{pieces.length}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="throw-area">
          <div className={'sticks' + (rolling ? ' rolling' : '')}>
            <svg viewBox="0 0 240 150">
              {[0, 1, 2, 3].map((i) => (
                <g key={i} className="stick" style={{ animationDelay: `${i * 0.05}s` }}>
                  <YutStick flat={rolling ? i % 2 === 0 : (shownThrow?.sticks[i] ?? i % 2 === 0)} x={45 + i * 50} y={75} w={30} h={126} rotate={(i - 1.5) * 6} />
                </g>
              ))}
            </svg>
          </div>
          <div className="throw-controls">
            <div className="throw-status">
              {state.finished ? (
                <b>놀이 끝!</b>
              ) : (
                <>
                  <b style={{ color: sideColor(turnSide) }}>{turnLabel ?? `${sideLabel(turnSide)} 차례`}</b>
                  <span className="message">{state.message}</span>
                </>
              )}
            </div>
            {state.pending.length > 0 && (
              <div className="pending">
                <span>움직일 결과</span>
                {state.pending.map((v, i) => (
                  <button
                    key={i}
                    className={'chip' + (v === value ? ' on' : '')}
                    disabled={!canMove}
                    onClick={() => {
                      setValue(v);
                      setSelected(null);
                      play('click');
                    }}
                  >
                    {YUT_NAMES[v]} ({v}칸)
                  </button>
                ))}
              </div>
            )}
            <button className="btn primary huge throw-btn" disabled={!canThrow} onClick={onThrow}>
              {canThrow ? '🥢 윷 던지기!' : canMove ? '말을 골라 움직여요' : myTurn ? '잠깐만요…' : '친구 차례예요'}
            </button>
            {canMove && <p className="hint-line">반짝이는 말을 누른 뒤, 초록색 동그라미를 눌러요.</p>}
          </div>
        </div>
      </aside>
    </div>
  );
}
