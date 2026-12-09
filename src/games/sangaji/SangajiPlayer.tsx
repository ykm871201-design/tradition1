/** 산가지 퍼즐 판: 끌어서 옮기기(자석처럼 맞춰짐), 눌러서 옮기기, 돌리기, 되돌리기, 처음으로 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildSlots, isSolved, movedCount, type PuzzleDef, type Slot } from '../../../shared/sangaji';
import { play } from '../../lib/sound';

const U = 100; // 1칸 = 100

function center(s: Slot) {
  return { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 };
}
function angleOf(s: Slot) {
  return ((Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI + 180) % 180;
}

export interface SangajiPlayerProps {
  puzzle: PuzzleDef;
  disabled?: boolean;
  onSolved: (sticks: string[]) => void;
  onMessage?: (text: string, kind?: 'info' | 'error' | 'good') => void;
  showHint?: boolean;
}

export function SangajiPlayer({ puzzle, disabled, onSolved, onMessage, showHint }: SangajiPlayerProps) {
  const slots = useMemo(() => buildSlots(puzzle.lattice), [puzzle]);
  const byId = useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots]);
  const [sticks, setSticks] = useState<string[]>(puzzle.initial);
  const [history, setHistory] = useState<string[][]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; sx: number; sy: number; x: number; y: number; moved: boolean } | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const solvedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setSticks(puzzle.initial);
    setHistory([]);
    setSel(null);
    setHintOpen(false);
    solvedRef.current = false;
  }, [puzzle]);

  const set = useMemo(() => new Set(sticks), [sticks]);
  const moved = movedCount(puzzle, sticks);

  // 화면 범위
  const xs = slots.flatMap((s) => [s.x1, s.x2]);
  const ys = slots.flatMap((s) => [s.y1, s.y2]);
  const minX = Math.min(...xs) - 0.5;
  const minY = Math.min(...ys) - 0.5;
  const vw = (Math.max(...xs) - Math.min(...xs) + 1) * U;
  const vh = (Math.max(...ys) - Math.min(...ys) + 1) * U;
  const X = (v: number) => (v - minX) * U;
  const Y = (v: number) => (v - minY) * U;

  const toUnits = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x / U + minX, y: p.y / U + minY };
  };

  const tryMove = (from: string, to: string) => {
    if (from === to || set.has(to)) return false;
    const next = sticks.map((s) => (s === from ? to : s));
    if (movedCount(puzzle, next) > puzzle.maxMoves) {
      play('wrong');
      onMessage?.(`막대는 ${puzzle.maxMoves}개까지만 옮길 수 있어요. "되돌리기"를 눌러 보세요.`, 'error');
      return false;
    }
    play('place');
    setHistory((h) => [...h, sticks]);
    setSticks(next);
    setSel(null);
    return true;
  };

  useEffect(() => {
    if (solvedRef.current) return;
    if (isSolved(puzzle, sticks) && movedCount(puzzle, sticks) <= puzzle.maxMoves) {
      solvedRef.current = true;
      onSolved(sticks);
    }
  }, [sticks, puzzle, onSolved]);

  const nearestEmpty = (p: { x: number; y: number }, except: string) => {
    let best: Slot | null = null;
    let bd = 0.62;
    for (const s of slots) {
      if (set.has(s.id) && s.id !== except) continue;
      const c = center(s);
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  };

  const target = drag && drag.moved ? nearestEmpty({ x: drag.x, y: drag.y }, drag.id) : null;

  const onStickDown = (id: string, e: React.PointerEvent) => {
    if (disabled) return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    const p = toUnits(e);
    setDrag({ id, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false });
  };
  const onMoveEv = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toUnits(e);
    const moved2 = drag.moved || Math.hypot(p.x - drag.sx, p.y - drag.sy) > 0.12;
    setDrag({ ...drag, x: p.x, y: p.y, moved: moved2 });
  };
  const onUp = () => {
    if (!drag) return;
    if (drag.moved) {
      if (target && target.id !== drag.id) tryMove(drag.id, target.id);
    } else {
      play('click');
      setSel((s) => (s === drag.id ? null : drag.id));
    }
    setDrag(null);
  };

  const rotate = () => {
    if (!sel) {
      onMessage?.('먼저 돌릴 막대를 눌러 골라요.');
      return;
    }
    const s = byId.get(sel)!;
    const c = center(s);
    const a = angleOf(s);
    let best: Slot | null = null;
    let bd = 0.8;
    for (const o of slots) {
      if (set.has(o.id)) continue;
      const diff = Math.abs(angleOf(o) - a);
      if (Math.min(diff, 180 - diff) < 10) continue;
      const d = Math.hypot(center(o).x - c.x, center(o).y - c.y);
      if (d < bd - 1e-9 || (best && Math.abs(d - bd) < 1e-9 && angleOf(o) > angleOf(best))) {
        bd = d;
        best = o;
      }
    }
    if (!best) {
      play('wrong');
      onMessage?.('이 막대는 돌릴 자리가 없어요.', 'error');
      return;
    }
    const id = sel;
    if (tryMove(id, best.id)) setSel(best.id);
  };

  const undo = () => {
    if (!history.length) return;
    play('click');
    setSticks(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSel(null);
  };
  const reset = () => {
    play('click');
    setSticks(puzzle.initial);
    setHistory([]);
    setSel(null);
  };

  const stickEl = (s: Slot, key: string, cls: string, dx = 0, dy = 0, handlers?: object) => {
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const shrink = 0.07 / len;
    const x1 = s.x1 + (s.x2 - s.x1) * shrink + dx;
    const y1 = s.y1 + (s.y2 - s.y1) * shrink + dy;
    const x2 = s.x2 - (s.x2 - s.x1) * shrink + dx;
    const y2 = s.y2 - (s.y2 - s.y1) * shrink + dy;
    const mx = (X(x1) + X(x2)) / 2;
    const my = (Y(y1) + Y(y2)) / 2;
    return (
      <g key={key} data-id={key} className={cls} {...handlers}>
        <line x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} className="stick-hit" />
        <line x1={X(x1) + 3.5} y1={Y(y1) + 5} x2={X(x2) + 3.5} y2={Y(y2) + 5} className="stick-shadow" />
        <line x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} className="stick-outline" />
        <line x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} className="stick-body" />
        <line x1={X(x1)} y1={Y(y1) - 1.5} x2={X(x2)} y2={Y(y2) - 1.5} className="stick-highlight" />
        <line x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} className="stick-grain" />
        <circle cx={mx} cy={my} r={2.2} className="stick-node" />
      </g>
    );
  };

  return (
    <div className="sangaji-player">
      <div className="sangaji-top">
        <span className={'move-count' + (moved >= puzzle.maxMoves ? ' full' : '')}>
          옮긴 막대 <b>{moved}</b> / {puzzle.maxMoves}
        </span>
        <div className="sangaji-tools">
          <button className="btn small" onClick={rotate} disabled={disabled}>
            🔃 돌리기
          </button>
          <button className="btn small" onClick={undo} disabled={disabled || !history.length}>
            ↩️ 되돌리기
          </button>
          <button className="btn small" onClick={reset} disabled={disabled}>
            ⏮️ 처음으로
          </button>
          {showHint && (
            <button className="btn small hint" onClick={() => setHintOpen((v) => !v)}>
              💡 힌트
            </button>
          )}
        </div>
      </div>
      {showHint && hintOpen && <p className="hint-box">💡 {puzzle.hint}</p>}
      <div className="sangaji-board">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${vw} ${vh}`}
          className="sangaji-svg"
          onPointerMove={onMoveEv}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(null)}
        >
          {slots.map((s) =>
            set.has(s.id) ? null : (
              <line
                key={'e' + s.id}
                data-slot={s.id}
                x1={X(s.x1 + (s.x2 - s.x1) * 0.12)}
                y1={Y(s.y1 + (s.y2 - s.y1) * 0.12)}
                x2={X(s.x2 - (s.x2 - s.x1) * 0.12)}
                y2={Y(s.y2 - (s.y2 - s.y1) * 0.12)}
                className={'empty-slot' + (sel ? ' selectable' : '') + (target?.id === s.id ? ' target' : '')}
                onClick={() => sel && !disabled && tryMove(sel, s.id)}
              />
            ),
          )}
          {target && stickEl(target, 'ghost', 'stick ghost')}
          {sticks.map((id) => {
            const s = byId.get(id);
            if (!s) return null;
            const isDrag = drag?.id === id && drag.moved;
            const dx = isDrag ? drag!.x - drag!.sx : 0;
            const dy = isDrag ? drag!.y - drag!.sy : 0;
            const isMoved = !puzzle.initial.includes(id);
            return stickEl(s, id, 'stick' + (sel === id ? ' selected' : '') + (isDrag ? ' dragging' : '') + (isMoved ? ' moved' : ''), dx, dy, {
              onPointerDown: (e: React.PointerEvent) => onStickDown(id, e),
            });
          })}
        </svg>
      </div>
    </div>
  );
}
