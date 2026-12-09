/** 투호 마당: 끌어서 겨누고 놓아서 던지기 */
import { useEffect, useRef, useState } from 'react';
import { ANGLE_MAX, ANGLE_MIN, POT, RELEASE, positionAt, potDistance, quantize, simulateThrow, type ThrowInput, type ThrowResult } from '../../../shared/tuho';
import { play } from '../../lib/sound';
import { AvatarArt } from '../../components/Avatar';

const W = 1000;
const H = 540;
const SC = 190; // 1m = 190
const OX = 110;
const GY = 500;
const sx = (x: number) => OX + x * SC;
const sy = (y: number) => GY - y * SC;
const PULL_MAX = 230;

interface Flight {
  input: ThrowInput;
  result: ThrowResult;
  dist: number;
  start: number;
  t: number;
}

export interface TuhoFieldProps {
  arrowIndex: number; // 다음에 던질 화살 번호 (0~9)
  arrowsLeft: number;
  inPot: number; // 항아리에 들어간 화살 수
  disabled: boolean;
  avatar: number;
  onThrow: (input: ThrowInput, result: ThrowResult) => void; // 손을 뗄 때
  onLanded?: (result: ThrowResult) => void; // 애니메이션이 끝났을 때
}

export function TuhoField({ arrowIndex, arrowsLeft, inPot, disabled, avatar, onThrow, onLanded }: TuhoFieldProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ sx: number; sy: number; x: number; y: number } | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [landed, setLanded] = useState<{ result: ThrowResult; dist: number; key: number } | null>(null);
  const dist = flight ? flight.dist : potDistance(arrowIndex);

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const aim = (d: { sx: number; sy: number; x: number; y: number }): ThrowInput => {
    const dx = d.sx - d.x;
    const dy = d.y - d.sy;
    let angle = (Math.atan2(dy, Math.max(dx, 0.0001)) * 180) / Math.PI;
    if (dx <= 0 && dy <= 0) angle = ANGLE_MIN;
    angle = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, angle));
    const power = Math.min(1, Math.hypot(dx, dy) / PULL_MAX);
    return quantize({ angle, power });
  };

  const canThrow = !disabled && !flight && arrowsLeft > 0;

  const onDown = (e: React.PointerEvent) => {
    if (!canThrow) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const p = toSvg(e);
    setDrag({ sx: p.x, sy: p.y, x: p.x, y: p.y });
    setLanded(null);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toSvg(e);
    setDrag({ ...drag, x: p.x, y: p.y });
  };
  const onUp = () => {
    if (!drag) return;
    const input = aim(drag);
    setDrag(null);
    if (input.power < 0.06) return; // 살짝 누른 것은 취소
    const result = simulateThrow(input, arrowIndex);
    play('swish');
    setFlight({ input, result, dist: potDistance(arrowIndex), start: performance.now(), t: 0 });
    onThrow(input, result);
  };

  // 비행 애니메이션
  useEffect(() => {
    if (!flight) return;
    let raf = 0;
    const tick = () => {
      const t = (performance.now() - flight.start) / 1000;
      if (t >= flight.result.tEnd) {
        play(flight.result.hit ? 'hit' : 'miss');
        setLanded({ result: flight.result, dist: flight.dist, key: Date.now() });
        setFlight(null);
        onLanded?.(flight.result);
        return;
      }
      setFlight((f) => (f ? { ...f, t } : f));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flight?.start]);

  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => setLanded(null), 1600);
    return () => clearTimeout(t);
  }, [landed]);

  // 조준 미리보기
  const preview: [number, number][] = [];
  const cur = drag ? aim(drag) : null;
  if (cur && cur.power >= 0.06) {
    const r = simulateThrow(cur, arrowIndex);
    const tMax = r.tEnd * 0.42;
    for (let t = 0.05; t < tMax; t += 0.045) {
      const p = positionAt(cur, t);
      preview.push([sx(p.x), sy(p.y)]);
    }
  }

  // 날아가는 화살
  let arrow: { x: number; y: number; rot: number } | null = null;
  if (flight) {
    const p = positionAt(flight.input, Math.min(flight.t, flight.result.tEnd));
    arrow = { x: sx(p.x), y: sy(Math.max(0, p.y)), rot: (Math.atan2(-p.vy, p.vx) * 180) / Math.PI };
  }

  const px = sx(dist);
  const mouthY = sy(POT.mouthY);
  const mw = POT.halfMouth * SC;
  const bw = POT.bodyHalf * SC;

  return (
    <div className={'tuho-field' + (canThrow ? ' ready' : '')}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="tuho-svg"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => setDrag(null)}
        role="img"
        aria-label="투호 마당"
      >
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#bfe3f5" />
            <stop offset="1" stopColor="#f8efd9" />
          </linearGradient>
          <linearGradient id="pot" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2f6d9f" />
            <stop offset="0.45" stopColor="#5b9bd0" />
            <stop offset="1" stopColor="#24557e" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#sky)" />
        {/* 한옥 지붕과 담 */}
        <path d={`M0 210 Q250 150 520 190 Q760 150 1000 200 L1000 260 L0 260Z`} fill="#4a4a5a" opacity={0.85} />
        <rect x={0} y={258} width={W} height={60} fill="#d9c3a0" />
        {Array.from({ length: 14 }, (_, i) => (
          <rect key={i} x={i * 75 + 10} y={270} width={50} height={36} rx={4} fill="#e9d8b8" stroke="#bfa47a" strokeWidth={2} />
        ))}
        <rect x={0} y={318} width={W} height={H - 318} fill="#e7cf9e" />
        <rect x={0} y={GY} width={W} height={H - GY} fill="#d2b27a" />
        {/* 거리 표시 */}
        {[1, 2, 3, 4].map((m) => (
          <g key={m}>
            <line x1={sx(m)} y1={GY} x2={sx(m)} y2={GY + 12} stroke="#a3824c" strokeWidth={3} />
            <text x={sx(m)} y={GY + 32} textAnchor="middle" className="field-label">
              {m}m
            </text>
          </g>
        ))}
        {/* 던지는 친구 */}
        <g transform={`translate(${OX - 95} ${sy(RELEASE.y) - 40})`}>
          <rect x={22} y={90} width={56} height={90} rx={22} fill="#4a7fd0" />
          <g transform="scale(1)">
            <AvatarArt id={avatar} />
          </g>
        </g>
        {/* 항아리 */}
        <g className="pot" style={{ transform: `translateX(${px}px)` }}>
          <ellipse cx={0} cy={GY + 4} rx={bw + 18} ry={12} fill="rgba(80,50,20,.25)" />
          <path
            d={`M${-mw - 4} ${mouthY + 14} Q${-bw - 14} ${mouthY + 60} ${-bw} ${GY - 30} Q${-bw + 6} ${GY} 0 ${GY} Q${bw - 6} ${GY} ${bw} ${GY - 30} Q${bw + 14} ${mouthY + 60} ${mw + 4} ${mouthY + 14} Z`}
            fill="url(#pot)"
            stroke="#1d4466"
            strokeWidth={4}
          />
          <rect x={-bw - 26} y={mouthY + 24} width={20} height={38} rx={8} fill="#3c7cb2" stroke="#1d4466" strokeWidth={3} />
          <rect x={bw + 6} y={mouthY + 24} width={20} height={38} rx={8} fill="#3c7cb2" stroke="#1d4466" strokeWidth={3} />
          <path d={`M-30 ${mouthY + 80} q30 -24 60 0 q-30 24 -60 0z`} fill="#f2b632" />
          <circle cx={0} cy={mouthY + 80} r={8} fill="#d1453b" />
          {/* 들어간 화살들 */}
          {Array.from({ length: Math.min(inPot, 10) }, (_, i) => {
            const a = (i - (Math.min(inPot, 10) - 1) / 2) * 7;
            return (
              <g key={i} transform={`translate(${(i % 5) * 6 - 12} ${mouthY + 6}) rotate(${a})`}>
                <line x1={0} y1={0} x2={0} y2={-110} stroke="#8a5a2b" strokeWidth={5} strokeLinecap="round" />
                <path d="M-7 -104 L0 -124 L7 -104" fill="#f2b632" />
              </g>
            );
          })}
          <rect x={-mw - 8} y={mouthY - 4} width={(mw + 8) * 2} height={20} rx={8} fill="#24557e" stroke="#1d4466" strokeWidth={4} />
          <ellipse cx={0} cy={mouthY + 2} rx={mw} ry={6} fill="#0e2638" />
        </g>
        {/* 조준 점선 */}
        {preview.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={7 - i * 0.18} fill="#fff" stroke="#d1453b" strokeWidth={2} opacity={0.95 - i * 0.025} />
        ))}
        {/* 손에 든 화살 */}
        {canThrow && !arrow && (
          <g transform={`translate(${sx(RELEASE.x)} ${sy(RELEASE.y)}) rotate(${-(cur?.angle ?? 40)})`}>
            <ArrowShape />
          </g>
        )}
        {arrow && (
          <g transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.rot})`}>
            <ArrowShape />
          </g>
        )}
        {landed && !landed.result.hit && (
          <g transform={`translate(${sx(landed.result.endX)} ${sy(landed.result.endY)}) rotate(${landed.result.outcome === 'rim' ? -50 : 12})`} opacity={0.8}>
            <ArrowShape />
          </g>
        )}
        {/* 끌기 표시 */}
        {drag && cur && (
          <g>
            <line x1={drag.sx} y1={drag.sy} x2={drag.x} y2={drag.y} stroke="#8a5a2b" strokeWidth={5} strokeDasharray="10 8" strokeLinecap="round" />
            <circle cx={drag.x} cy={drag.y} r={16} fill="#fff" stroke="#8a5a2b" strokeWidth={4} />
          </g>
        )}
        {landed && (
          <g key={landed.key} className={'land-pop ' + (landed.result.hit ? 'good' : 'bad')}>
            <text x={landed.result.hit ? sx(landed.dist) : W / 2} y={landed.result.hit ? mouthY - 150 : 140} textAnchor="middle">
              {landed.result.hit ? '쏙! 들어갔다!' : landed.result.outcome === 'rim' ? '아깝다! 입구에 맞았어요' : landed.result.outcome === 'short' ? '조금 더 세게!' : '조금 더 살살!'}
            </text>
          </g>
        )}
        {landed?.result.hit && (
          <g className="sparkle" style={{ transform: `translate(${sx(landed.dist)}px, ${mouthY}px)` }}>
            {Array.from({ length: 10 }, (_, i) => (
              <circle key={i} r={6} fill={['#f2b632', '#d1453b', '#3c6bc4', '#3a9a5b'][i % 4]} style={{ ['--a' as string]: `${i * 36}deg` }} />
            ))}
          </g>
        )}
      </svg>
      <div className="tuho-gauge">
        {cur ? (
          <>
            <span>힘</span>
            <span className="gauge">
              <span style={{ width: `${cur.power * 100}%` }} />
            </span>
            <span>각도 {Math.round(cur.angle)}°</span>
          </>
        ) : canThrow ? (
          <span className="tip">👆 화면을 누른 채 왼쪽 아래로 끌었다가 놓아요!</span>
        ) : arrowsLeft <= 0 ? (
          <span className="tip">화살을 모두 던졌어요!</span>
        ) : (
          <span className="tip">…</span>
        )}
      </div>
    </div>
  );
}

function ArrowShape() {
  return (
    <g>
      <line x1={-70} y1={0} x2={34} y2={0} stroke="#8a5a2b" strokeWidth={6} strokeLinecap="round" />
      <path d="M30 -9 L52 0 L30 9 Z" fill="#d1453b" />
      <path d="M-70 0 l-14 -10 M-70 0 l-14 10 M-60 0 l-14 -10 M-60 0 l-14 10" stroke="#f2b632" strokeWidth={4} strokeLinecap="round" />
    </g>
  );
}
