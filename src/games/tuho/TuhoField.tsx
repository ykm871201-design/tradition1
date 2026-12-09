/** 투호 마당: 끌어서 겨누고 놓아서 던지기 */
import { useEffect, useId, useRef, useState } from 'react';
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
  const uid = useId().replace(/:/g, '');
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
    const tMax = r.tEnd * 0.44;
    for (let t = 0.045; t < tMax; t += 0.042) {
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

  const skyId = `ts-${uid}`;
  const sunId = `tsun-${uid}`;
  const mtnId = `tmtn-${uid}`;
  const yardId = `tyd-${uid}`;
  const groundId = `tgr-${uid}`;
  const potId = `tpt-${uid}`;
  const rimId = `trm-${uid}`;
  const avClipId = `tavc-${uid}`;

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
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8ec9eb" />
            <stop offset="52%" stopColor="#d3ecf8" />
            <stop offset="100%" stopColor="#fbf2dc" />
          </linearGradient>
          <radialGradient id={sunId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff8d6" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#ffe599" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#ffe599" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={mtnId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fb4b8" />
            <stop offset="100%" stopColor="#bfd4cd" />
          </linearGradient>
          <linearGradient id={yardId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#edd8ad" />
            <stop offset="100%" stopColor="#dfc088" />
          </linearGradient>
          <linearGradient id={groundId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cda76c" />
            <stop offset="100%" stopColor="#b58d52" />
          </linearGradient>
          <linearGradient id={potId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#215482" />
            <stop offset="28%" stopColor="#65a8de" />
            <stop offset="55%" stopColor="#3c7fb7" />
            <stop offset="86%" stopColor="#245887" />
            <stop offset="100%" stopColor="#183d60" />
          </linearGradient>
          <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1c4770" />
            <stop offset="35%" stopColor="#589bd2" />
            <stop offset="75%" stopColor="#2c6396" />
            <stop offset="100%" stopColor="#173858" />
          </linearGradient>
          <clipPath id={avClipId}>
            <circle cx={50} cy={50} r={47} />
          </clipPath>
        </defs>

        {/* 맑은 하늘과 부드러운 햇살 */}
        <rect width={W} height={H} fill={`url(#${skyId})`} />
        <circle cx={850} cy={78} r={74} fill={`url(#${sunId})`} />
        <circle cx={850} cy={78} r={26} fill="#fff7cf" opacity={0.9} />

        {/* 전통 구름 */}
        <g fill="#ffffff" opacity={0.82}>
          <path d="M98 76 q14 -16 32 -7 q16 -14 34 3 q14 -2 12 12 h-82 q-6 -7 4 -8z" />
          <path d="M430 56 q16 -18 38 -8 q20 -16 42 3 q16 -2 13 13 h-98 q-6 -7 5 -8z" opacity={0.75} />
          <path d="M688 94 q12 -14 28 -6 q14 -12 30 3 q12 -2 10 10 h-72 q-5 -6 4 -7z" opacity={0.7} />
        </g>

        {/* 먼 산수화 산맥 */}
        <path d="M0 245 Q140 162 290 212 Q445 138 625 206 Q800 144 1000 198 L1000 280 L0 280 Z" fill={`url(#${mtnId})`} opacity={0.55} />
        <path d="M0 258 Q210 188 415 234 Q635 172 865 228 Q940 206 1000 218 L1000 280 L0 280 Z" fill="#9fbca6" opacity={0.45} />

        {/* 담 너머 소나무와 매화 가지 */}
        <g opacity={0.92}>
          {/* 왼쪽 소나무 */}
          <path d="M46 270 Q52 220 40 175" stroke="#6f4a2b" strokeWidth={11} fill="none" strokeLinecap="round" />
          <path d="M45 215 Q74 198 102 204" stroke="#6f4a2b" strokeWidth={6} fill="none" strokeLinecap="round" />
          <ellipse cx={42} cy={170} rx={44} ry={22} fill="#467a4e" />
          <ellipse cx={72} cy={184} rx={36} ry={18} fill="#548c5a" />
          <ellipse cx={106} cy={200} rx={30} ry={15} fill="#467a4e" />
          {/* 오른쪽 매화 가지 */}
          <path d="M985 268 Q940 220 886 200 Q842 184 808 192" stroke="#66412a" strokeWidth={7} fill="none" strokeLinecap="round" />
          <path d="M926 218 Q900 185 872 172" stroke="#66412a" strokeWidth={4.5} fill="none" strokeLinecap="round" />
          {[
            [812, 191],
            [836, 184],
            [864, 195],
            [876, 173],
            [904, 190],
            [938, 214],
          ].map(([bx, by], i) => (
            <g key={i} transform={`translate(${bx} ${by})`}>
              <circle cx={0} cy={-4} r={4.5} fill="#ffbfd0" />
              <circle cx={4} cy={0} r={4.5} fill="#ffbfd0" />
              <circle cx={0} cy={4} r={4.5} fill="#ffbfd0" />
              <circle cx={-4} cy={0} r={4.5} fill="#ffbfd0" />
              <circle cx={0} cy={0} r={2.4} fill="#ffe169" />
            </g>
          ))}
        </g>

        {/* 한옥 지붕과 꽃담 */}
        <g>
          {/* 지붕 기와 곡선 */}
          <path d="M-10 218 Q245 182 500 202 Q755 182 1010 218 L1010 256 L-10 256 Z" fill="#464b5c" />
          <path d="M-10 218 Q245 182 500 202 Q755 182 1010 218" fill="none" stroke="#303442" strokeWidth={5} />
          {/* 기와 골 */}
          {Array.from({ length: 24 }, (_, i) => (
            <line key={i} x1={i * 44 + 8} y1={202} x2={i * 44 + 4} y2={255} stroke="#5d6377" strokeWidth={2} opacity={0.55} />
          ))}
          {/* 나무 서까래 & 처마 띠 */}
          <rect x={0} y={252} width={W} height={10} fill="#7d4e25" />
          <rect x={0} y={262} width={W} height={58} fill="#e5d4b5" />
          {/* 꽃담(화방벽) 무늬 */}
          <line x1={0} y1={266} x2={W} y2={266} stroke="#c7ae84" strokeWidth={2} />
          {Array.from({ length: 13 }, (_, i) => {
            const wx = i * 78 + 12;
            return (
              <g key={i}>
                <rect x={wx} y={272} width={58} height={38} rx={4} fill="#efe3ca" stroke="#c3a77d" strokeWidth={2} />
                <path d={`M${wx + 29} 279 L${wx + 42} 291 L${wx + 29} 303 L${wx + 16} 291 Z`} fill="none" stroke="#cfb389" strokeWidth={1.8} />
              </g>
            );
          })}
          {/* 담장 하단 기단석 */}
          <rect x={0} y={316} width={W} height={10} fill="#b9a385" />
        </g>

        {/* 한옥 마당과 흙바닥 */}
        <rect x={0} y={326} width={W} height={GY - 326} fill={`url(#${yardId})`} />
        <ellipse cx={520} cy={412} rx={360} ry={22} fill="#f5e6c4" opacity={0.35} />
        <rect x={0} y={GY} width={W} height={H - GY} fill={`url(#${groundId})`} />
        <line x1={0} y1={GY} x2={W} y2={GY} stroke="#a67f45" strokeWidth={3} />

        {/* 던지는 선 표시 */}
        <g>
          <ellipse cx={OX + 2} cy={GY + 2} rx={18} ry={5} fill="#8a6230" opacity={0.45} />
          <line x1={OX + 12} y1={GY - 8} x2={OX + 12} y2={GY + 12} stroke="#7c4e21" strokeWidth={4} strokeLinecap="round" />
        </g>

        {/* 거리 팻말 (1m~4m) */}
        {[1, 2, 3, 4].map((m) => (
          <g key={m}>
            <line x1={sx(m)} y1={GY} x2={sx(m)} y2={GY + 11} stroke="#7a5628" strokeWidth={3.5} strokeLinecap="round" />
            <rect x={sx(m) - 24} y={GY + 12} width={48} height={22} rx={7} fill="#f7e6c4" stroke="#9e743c" strokeWidth={1.8} />
            <text x={sx(m)} y={GY + 28} textAnchor="middle" className="field-label">
              {m}m
            </text>
          </g>
        ))}

        {/* 던지는 친구 (마당에 자연스럽게 선 캐릭터) */}
        <g transform={`translate(${OX - 92} ${sy(RELEASE.y) - 36})`}>
          {/* 발밑 그림자 */}
          <ellipse cx={50} cy={224} rx={36} ry={8} fill="rgba(70,42,14,.25)" />
          {/* 꽃신 */}
          <ellipse cx={36} cy={220} rx={13} ry={6.5} fill="#3d4d6b" stroke="#243045" strokeWidth={2} />
          <ellipse cx={64} cy={220} rx={13} ry={6.5} fill="#3d4d6b" stroke="#243045" strokeWidth={2} />
          {/* 한복 하의(치마/바지) */}
          <path d="M24 148 Q20 188 18 218 L82 218 Q80 188 76 148 Z" fill="#f3ebd8" stroke="#9b7b52" strokeWidth={2.6} strokeLinejoin="round" />
          <path d="M50 154 V216" stroke="#dfd0b2" strokeWidth={2.2} />
          {/* 상체 + 전통 원형 배지 스타일 아바타 */}
          <g transform="translate(0 58)">
            <circle cx={50} cy={50} r={49} fill="#fff7e6" stroke="#8a5a2b" strokeWidth={4} />
            <g clipPath={`url(#${avClipId})`}>
              <AvatarArt id={avatar} />
            </g>
          </g>
        </g>

        {/* 항아리 (청화백자/청자 투호 병) */}
        <g className="pot" style={{ transform: `translateX(${px}px)` }}>
          {/* 바닥 그림자 */}
          <ellipse cx={0} cy={GY + 5} rx={bw + 22} ry={12} fill="rgba(70,42,14,.28)" />

          {/* 입구 안쪽 어두운 공간 (화살 뒤 레이어) */}
          <ellipse cx={0} cy={mouthY + 3} rx={mw + 2} ry={7} fill="#0e253b" />

          {/* 이미 들어간 화살들 (항아리 입구 안에서 솟아오르도록 배치) */}
          {Array.from({ length: Math.min(inPot, 10) }, (_, i) => {
            const count = Math.min(inPot, 10);
            const a = (i - (count - 1) / 2) * 6.5;
            const offsetX = ((i % 5) - 2) * 5.5;
            return (
              <g key={i} transform={`translate(${offsetX} ${mouthY + 8}) rotate(${a})`}>
                <line x1={0} y1={10} x2={0} y2={-106} stroke="#78451b" strokeWidth={5.5} strokeLinecap="round" />
                <line x1={-1.3} y1={6} x2={-1.3} y2={-104} stroke="#ce9556" strokeWidth={1.6} strokeLinecap="round" />
                {/* 깃털 */}
                <path d="M0 -106 L-9 -94 L0 -99 L9 -94 Z" fill="#f2b632" stroke="#b37810" strokeWidth={1.1} />
                <path d="M0 -116 L-7.5 -105 L0 -109 L7.5 -105 Z" fill="#e04f43" stroke="#992920" strokeWidth={1} />
              </g>
            );
          })}

          {/* 양쪽 귀(쌍이) - 전통 투호 병의 상징 */}
          <g>
            <rect x={-bw - 24} y={mouthY + 22} width={22} height={42} rx={9} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={3.2} />
            <ellipse cx={-bw - 13} cy={mouthY + 25} rx={6.5} ry={3} fill="#0d2236" />
            <rect x={bw + 2} y={mouthY + 22} width={22} height={42} rx={9} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={3.2} />
            <ellipse cx={bw + 13} cy={mouthY + 25} rx={6.5} ry={3} fill="#0d2236" />
          </g>

          {/* 항아리 몸통 */}
          <path
            d={`M${-mw - 5} ${mouthY + 14} Q${-bw - 16} ${mouthY + 58} ${-bw} ${GY - 26} Q${-bw + 8} ${GY} 0 ${GY} Q${bw - 8} ${GY} ${bw} ${GY - 26} Q${bw + 16} ${mouthY + 58} ${mw + 5} ${mouthY + 14} Z`}
            fill={`url(#${potId})`}
            stroke="#173a5c"
            strokeWidth={3.8}
          />
          {/* 도자기 광택 하이라이트 */}
          <path
            d={`M${-mw - 2} ${mouthY + 26} Q${-bw + 6} ${mouthY + 62} ${-bw + 15} ${GY - 28}`}
            fill="none"
            stroke="rgba(255,255,255,.34)"
            strokeWidth={7}
            strokeLinecap="round"
          />
          {/* 전통 금빛 띠 & 구름·태극 문양 */}
          <path d={`M${-bw + 4} ${mouthY + 54} Q0 ${mouthY + 68} ${bw - 4} ${mouthY + 54}`} fill="none" stroke="#f5cf6b" strokeWidth={2.6} opacity={0.9} />
          <path d={`M${-bw + 2} ${mouthY + 94} Q0 ${mouthY + 108} ${bw - 2} ${mouthY + 94}`} fill="none" stroke="#f5cf6b" strokeWidth={2.4} opacity={0.85} />
          <circle cx={0} cy={mouthY + 78} r={16} fill="#fff4d6" stroke="#f2b632" strokeWidth={2.6} />
          <path d={`M0 ${mouthY + 62} A16 16 0 0 1 0 ${mouthY + 94} A8 8 0 0 1 0 ${mouthY + 78} A8 8 0 0 0 0 ${mouthY + 62}Z`} fill="#d1453b" />
          <path d={`M0 ${mouthY + 94} A16 16 0 0 1 0 ${mouthY + 62} A8 8 0 0 1 0 ${mouthY + 78} A8 8 0 0 0 0 ${mouthY + 94}Z`} fill="#2c63b8" />

          {/* 항아리 앞쪽 입구 테두리 (화살을 자연스럽게 감쌈) */}
          <rect x={-mw - 9} y={mouthY - 4} width={(mw + 9) * 2} height={21} rx={9} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={3.6} />
          <path d={`M${-mw - 1} ${mouthY + 2} Q0 ${mouthY + 9} ${mw + 1} ${mouthY + 2}`} fill="none" stroke="rgba(255,255,255,.4)" strokeWidth={2.2} strokeLinecap="round" />
        </g>

        {/* 조준 점선 궤적 */}
        {preview.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={Math.max(3, 7.5 - i * 0.22)}
            fill="#fffdf5"
            stroke="#d1453b"
            strokeWidth={2.2}
            opacity={Math.max(0.2, 0.95 - i * 0.032)}
          />
        ))}

        {/* 손에 든 화살 */}
        {canThrow && !arrow && (
          <g transform={`translate(${sx(RELEASE.x)} ${sy(RELEASE.y)}) rotate(${-(cur?.angle ?? 40)})`}>
            <ArrowShape />
          </g>
        )}
        {/* 날아가는 화살 */}
        {arrow && (
          <g transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.rot})`}>
            <ArrowShape />
          </g>
        )}
        {/* 빗나간 화살 잔상 */}
        {landed && !landed.result.hit && (
          <g transform={`translate(${sx(landed.result.endX)} ${sy(landed.result.endY)}) rotate(${landed.result.outcome === 'rim' ? -50 : 14})`} opacity={0.85}>
            <ArrowShape />
          </g>
        )}

        {/* 끌기(당기기) 시각 가이드 */}
        {drag && cur && (
          <g>
            <circle cx={drag.sx} cy={drag.sy} r={10} fill="rgba(255,250,240,.65)" stroke="#8a5a2b" strokeWidth={3} />
            <line x1={drag.sx} y1={drag.sy} x2={drag.x} y2={drag.y} stroke="#8a5a2b" strokeWidth={5} strokeDasharray="10 8" strokeLinecap="round" />
            <circle cx={drag.x} cy={drag.y} r={20} fill="rgba(255,255,255,.92)" stroke="#d1453b" strokeWidth={4.5} />
            <circle cx={drag.x} cy={drag.y} r={6} fill="#d1453b" />
          </g>
        )}

        {/* 결과 팝업 문구 */}
        {landed && (
          <g key={landed.key} className={'land-pop ' + (landed.result.hit ? 'good' : 'bad')}>
            <text x={landed.result.hit ? sx(landed.dist) : W / 2} y={landed.result.hit ? mouthY - 150 : 138} textAnchor="middle">
              {landed.result.hit ? '쏙! 들어갔다!' : landed.result.outcome === 'rim' ? '아깝다! 입구에 맞았어요' : landed.result.outcome === 'short' ? '조금 더 세게!' : '조금 더 살살!'}
            </text>
          </g>
        )}

        {/* 명중 반짝이 효과 */}
        {landed?.result.hit && (
          <g className="sparkle" style={{ transform: `translate(${sx(landed.dist)}px, ${mouthY}px)` }}>
            {Array.from({ length: 12 }, (_, i) => (
              <circle key={i} r={i % 2 === 0 ? 7 : 5} fill={['#f2b632', '#d1453b', '#3c6bc4', '#3a9a5b'][i % 4]} style={{ ['--a' as string]: `${i * 30}deg` }} />
            ))}
          </g>
        )}
      </svg>

      <div className="tuho-gauge">
        {cur ? (
          <>
            <span className="gauge-label">힘</span>
            <span className="gauge">
              <span style={{ width: `${cur.power * 100}%` }} />
            </span>
            <span className="gauge-pct">{Math.round(cur.power * 100)}%</span>
            <span className="gauge-angle">각도 {Math.round(cur.angle)}°</span>
          </>
        ) : canThrow ? (
          <span className="tip">👆 화면을 누른 채 왼쪽 아래로 끌었다가 놓아요! (거리 {dist.toFixed(1)}m)</span>
        ) : arrowsLeft <= 0 ? (
          <span className="tip">화살을 모두 던졌어요!</span>
        ) : (
          <span className="tip">화살이 날아가고 있어요…</span>
        )}
      </div>
    </div>
  );
}

function ArrowShape() {
  return (
    <g>
      {/* 대나무 화살대 + 마디 + 하이라이트 */}
      <line x1={-72} y1={0} x2={34} y2={0} stroke="#6e3e17" strokeWidth={7.5} strokeLinecap="round" />
      <line x1={-71} y1={0} x2={33} y2={0} stroke="#c88d4b" strokeWidth={4.6} strokeLinecap="round" />
      <line x1={-70} y1={-1.3} x2={32} y2={-1.3} stroke="#f3cf92" strokeWidth={1.5} strokeLinecap="round" />
      <line x1={-36} y1={-3} x2={-36} y2={3} stroke="#7c471b" strokeWidth={2} />
      <line x1={-4} y1={-3} x2={-4} y2={3} stroke="#7c471b" strokeWidth={2} />
      {/* 붉은 실감개 */}
      <rect x={21} y={-4} width={9} height={8} rx={2} fill="#d1453b" stroke="#8c231b" strokeWidth={1} />
      {/* 화살촉 */}
      <path d="M29 -10 L54 0 L29 10 L34 0 Z" fill="#d9483d" stroke="#851f18" strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M34 -3 L49 0 L34 1 Z" fill="#ff9d94" opacity={0.65} />
      {/* 전통 깃털(황금·주홍 이중 깃) */}
      <path d="M-68 0 L-86 -12 L-76 0 L-86 12 Z" fill="#f4bc35" stroke="#b37b10" strokeWidth={1.3} strokeLinejoin="round" />
      <path d="M-56 0 L-73 -10 L-64 0 L-73 10 Z" fill="#e25044" stroke="#99281f" strokeWidth={1.2} strokeLinejoin="round" />
    </g>
  );
}
