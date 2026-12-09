/** 놀이별 대표 그림 (SVG, 외부 이미지 없음) */
import { useId } from 'react';
import type { GameId } from '../../shared/rooms';

export function YutStick({
  flat,
  x = 0,
  y = 0,
  w = 22,
  h = 120,
  rotate = 0,
}: {
  flat: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rotate?: number;
}) {
  // flat=true 이면 평평한 면(배, 밝은색)이 위, false 면 둥근 면(등, 무늬)이 위
  const uid = useId().replace(/:/g, '');
  const flatGrad = `yf-${uid}`;
  const roundGrad = `yr-${uid}`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <defs>
        <linearGradient id={flatGrad} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ecd09b" />
          <stop offset="28%" stopColor="#fdf0d0" />
          <stop offset="72%" stopColor="#f8e1b4" />
          <stop offset="100%" stopColor="#dfb87b" />
        </linearGradient>
        <linearGradient id={roundGrad} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8c4c1b" />
          <stop offset="28%" stopColor="#cf823e" />
          <stop offset="65%" stopColor="#b06224" />
          <stop offset="100%" stopColor="#773d14" />
        </linearGradient>
      </defs>
      {/* 바닥 그림자 */}
      <rect x={-w / 2 + 2.5} y={-h / 2 + 4.5} width={w} height={h} rx={w / 2} fill="rgba(55,28,8,.28)" />
      {/* 몸통 */}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={w / 2}
        fill={flat ? `url(#${flatGrad})` : `url(#${roundGrad})`}
        stroke="#6b3913"
        strokeWidth={2.2}
      />
      {flat ? (
        <>
          {/* 배(평평한 면): 부드러운 나뭇결 + 안쪽 깎임 테두리 */}
          <rect
            x={-w / 2 + 3.2}
            y={-h / 2 + 5}
            width={w - 6.4}
            height={h - 10}
            rx={(w - 6.4) / 2}
            fill="none"
            stroke="#e4be83"
            strokeWidth={1.6}
          />
          <path
            d={`M${-w * 0.14} ${-h / 2 + 12} Q${w * 0.08} 0 ${-w * 0.12} ${h / 2 - 12}`}
            fill="none"
            stroke="#d8ae71"
            strokeWidth={1.4}
            strokeLinecap="round"
            opacity={0.75}
          />
          <path
            d={`M${w * 0.16} ${-h / 2 + 18} Q${w * 0.04} ${h * 0.1} ${w * 0.14} ${h / 2 - 18}`}
            fill="none"
            stroke="#e8c893"
            strokeWidth={1.2}
            strokeLinecap="round"
            opacity={0.8}
          />
          <line x1={-w / 2 + 4.5} y1={-h / 2 + 10} x2={-w / 2 + 4.5} y2={h / 2 - 10} stroke="#fff7e2" strokeWidth={1.5} strokeLinecap="round" opacity={0.7} />
        </>
      ) : (
        <>
          {/* 등(둥근 면): 입체 하이라이트 + 전통 X각인 무늬 */}
          <rect x={-w / 2 + 3.5} y={-h / 2 + 6} width={Math.max(3, w * 0.18)} height={h - 12} rx={2} fill="#f0b06e" opacity={0.48} />
          {[-0.31, 0, 0.31].map((k) => (
            <g key={k} transform={`translate(0 ${k * h})`}>
              <path
                d={`M${-w / 2 + 4.5} -5.5 L${w / 2 - 4.5} 5.5 M${-w / 2 + 4.5} 5.5 L${w / 2 - 4.5} -5.5`}
                stroke="#f5c98c"
                strokeWidth={3.4}
                strokeLinecap="round"
                opacity={0.25}
              />
              <path
                d={`M${-w / 2 + 4.5} -5.5 L${w / 2 - 4.5} 5.5 M${-w / 2 + 4.5} 5.5 L${w / 2 - 4.5} -5.5`}
                stroke="#4f260a"
                strokeWidth={2.4}
                strokeLinecap="round"
              />
              <circle cx={0} cy={0} r={1.6} fill="#6e3610" />
            </g>
          ))}
        </>
      )}
    </g>
  );
}

export function GameArt({ game }: { game: GameId }) {
  const uid = useId().replace(/:/g, '');

  if (game === 'yut') {
    const bgId = `ybg-${uid}`;
    const matId = `ymat-${uid}`;
    const redId = `yred-${uid}`;
    const blueId = `yblu-${uid}`;
    return (
      <svg viewBox="0 0 220 150" className="game-art" aria-hidden>
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff4dc" />
            <stop offset="100%" stopColor="#f5d8a7" />
          </linearGradient>
          <pattern id={matId} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#f3d8a3" />
            <path d="M0 5 H10 M5 0 V10" stroke="#e5c17d" strokeWidth={1} />
          </pattern>
          <radialGradient id={redId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#f67a6e" />
            <stop offset="65%" stopColor="#d1453b" />
            <stop offset="100%" stopColor="#94261f" />
          </radialGradient>
          <radialGradient id={blueId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#729fe8" />
            <stop offset="65%" stopColor="#3c6bc4" />
            <stop offset="100%" stopColor="#244487" />
          </radialGradient>
        </defs>
        <rect x={0} y={0} width={220} height={150} rx={16} fill={`url(#${bgId})`} />
        {/* 부드러운 전통 구름 장식 */}
        <path d="M16 130 Q36 116 62 126 Q86 114 114 130" fill="none" stroke="#e6be83" strokeWidth={3} strokeLinecap="round" opacity={0.55} />
        {/* 윷판 그림자 + 나무 테두리 */}
        <rect x={17} y={19} width={116} height={116} rx={12} fill="rgba(94,58,23,.2)" />
        <rect x={14} y={14} width={116} height={116} rx={12} fill={`url(#${matId})`} stroke="#7d4f22" strokeWidth={4.5} />
        <rect x={19} y={19} width={106} height={106} rx={8} fill="none" stroke="#c89652" strokeWidth={1.6} />
        {/* 대각선 + 바깥선 */}
        <path d="M29 29 H115 V115 H29 Z" fill="none" stroke="#9b6a3a" strokeWidth={2.2} />
        <path d="M29 29 L115 115 M115 29 L29 115" stroke="#9b6a3a" strokeWidth={2} strokeDasharray="3 4" />
        {[29, 46.2, 63.4, 80.6, 97.8, 115].map((v) => (
          <g key={v}>
            <circle cx={v} cy={29} r={3.6} fill="#fffaf0" stroke="#8a5a2b" strokeWidth={1.8} />
            <circle cx={v} cy={115} r={3.6} fill="#fffaf0" stroke="#8a5a2b" strokeWidth={1.8} />
            <circle cx={29} cy={v} r={3.6} fill="#fffaf0" stroke="#8a5a2b" strokeWidth={1.8} />
            <circle cx={115} cy={v} r={3.6} fill="#fffaf0" stroke="#8a5a2b" strokeWidth={1.8} />
          </g>
        ))}
        {/* 꼭짓점과 중앙 방 */}
        {[
          [29, 29],
          [115, 29],
          [29, 115],
          [115, 115],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r={6} fill="#fff2d2" stroke="#8a5a2b" strokeWidth={2.2} />
        ))}
        <circle cx={72} cy={72} r={9} fill="#fbe0a6" stroke="#b63d34" strokeWidth={2.4} />
        <circle cx={72} cy={72} r={3.8} fill="#d1453b" />
        {/* 입체 말 */}
        <g transform="translate(46.2 29)">
          <circle cx={1} cy={2.5} r={8.5} fill="rgba(40,20,5,.25)" />
          <circle r={8.5} fill={`url(#${blueId})`} stroke="#fff" strokeWidth={2.2} />
          <circle cx={-2.5} cy={-2.5} r={2.2} fill="rgba(255,255,255,.55)" />
        </g>
        <g transform="translate(115 63.4)">
          <circle cx={1} cy={2.5} r={8.5} fill="rgba(40,20,5,.25)" />
          <circle r={8.5} fill={`url(#${redId})`} stroke="#fff" strokeWidth={2.2} />
          <circle cx={-2.5} cy={-2.5} r={2.2} fill="rgba(255,255,255,.55)" />
        </g>
        {/* 윷가락 4개 부채꼴 배치 */}
        <YutStick flat x={150} y={76} w={15} h={90} rotate={-22} />
        <YutStick flat={false} x={169} y={74} w={15} h={92} rotate={-5} />
        <YutStick flat x={188} y={76} w={15} h={90} rotate={12} />
        <YutStick flat={false} x={203} y={84} w={14} h={84} rotate={27} />
        {/* 반짝이 */}
        <path d="M168 18 l2.2 5.2 5.2 2.2 -5.2 2.2 -2.2 5.2 -2.2 -5.2 -5.2 -2.2 5.2 -2.2z" fill="#f2b632" />
      </svg>
    );
  }

  if (game === 'gonu') {
    const bgId = `gbg-${uid}`;
    const woodId = `gwd-${uid}`;
    const wellId = `gwl-${uid}`;
    const blueId = `gbl-${uid}`;
    const redId = `grd-${uid}`;
    return (
      <svg viewBox="0 0 220 150" className="game-art" aria-hidden>
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#eff8e6" />
            <stop offset="100%" stopColor="#d7ecc6" />
          </linearGradient>
          <linearGradient id={woodId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f1d39d" />
            <stop offset="55%" stopColor="#e5be7e" />
            <stop offset="100%" stopColor="#d4a259" />
          </linearGradient>
          <radialGradient id={wellId} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#9cd9f7" />
            <stop offset="70%" stopColor="#4c9bc9" />
            <stop offset="100%" stopColor="#2c6f9c" />
          </radialGradient>
          <radialGradient id={blueId} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#77a6f0" />
            <stop offset="65%" stopColor="#3c6bc4" />
            <stop offset="100%" stopColor="#214285" />
          </radialGradient>
          <radialGradient id={redId} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#f57c70" />
            <stop offset="65%" stopColor="#d1453b" />
            <stop offset="100%" stopColor="#8d241c" />
          </radialGradient>
        </defs>
        <rect x={0} y={0} width={220} height={150} rx={16} fill={`url(#${bgId})`} />
        {/* 나뭇잎 장식 */}
        <path d="M24 38 Q12 24 28 18 Q36 30 24 38Z" fill="#89be72" opacity={0.6} />
        <path d="M196 118 Q208 104 192 98 Q184 110 196 118Z" fill="#89be72" opacity={0.6} />
        {/* 고누 나무판 */}
        <rect x={47} y={14} width={132} height={128} rx={14} fill="rgba(78,48,18,.22)" />
        <rect x={44} y={9} width={132} height={128} rx={14} fill={`url(#${woodId})`} stroke="#7a4c21" strokeWidth={4.5} />
        <rect x={51} y={16} width={118} height={114} rx={9} fill="none" stroke="#c3924f" strokeWidth={1.6} strokeDasharray="5 4" />
        {/* 음각선 */}
        <circle cx={110} cy={73} r={44} fill="none" stroke="#f7dfb3" strokeWidth={6} opacity={0.5} />
        <circle cx={110} cy={73} r={44} fill="none" stroke="#6b3f17" strokeWidth={4.2} />
        <path d="M110 29 V117 M66 73 H154" stroke="#6b3f17" strokeWidth={4.2} strokeLinecap="round" />
        {/* 우물 포인트 */}
        <circle cx={110} cy={73} r={12} fill={`url(#${wellId})`} stroke="#386a8c" strokeWidth={2.5} />
        <path d="M104 73 q3 -3 6 0 t6 0" stroke="#e4f7ff" strokeWidth={1.8} fill="none" strokeLinecap="round" />
        {/* 고누 알 4개 */}
        {[
          { x: 110, y: 29, fill: `url(#${blueId})` },
          { x: 66, y: 73, fill: `url(#${blueId})` },
          { x: 154, y: 73, fill: `url(#${redId})` },
          { x: 110, y: 117, fill: `url(#${redId})` },
        ].map((s, i) => (
          <g key={i} transform={`translate(${s.x} ${s.y})`}>
            <circle cx={1.5} cy={3} r={12} fill="rgba(55,30,10,.28)" />
            <circle r={12} fill={s.fill} stroke="#fff" strokeWidth={2.8} />
            <circle r={7.5} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1.4} />
            <ellipse cx={-3.5} cy={-4} rx={3.2} ry={2.2} fill="rgba(255,255,255,.55)" transform="rotate(-25 -3.5 -4)" />
          </g>
        ))}
      </svg>
    );
  }

  if (game === 'tuho') {
    const skyId = `tsky-${uid}`;
    const potId = `tpot-${uid}`;
    const rimId = `trim-${uid}`;
    return (
      <svg viewBox="0 0 220 150" className="game-art" aria-hidden>
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c7e8fa" />
            <stop offset="65%" stopColor="#edf6fb" />
            <stop offset="100%" stopColor="#f4e2bc" />
          </linearGradient>
          <linearGradient id={potId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#265c8c" />
            <stop offset="30%" stopColor="#5ea2d8" />
            <stop offset="55%" stopColor="#3c7fb7" />
            <stop offset="100%" stopColor="#1b4368" />
          </linearGradient>
          <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1f4d78" />
            <stop offset="40%" stopColor="#4f92c8" />
            <stop offset="100%" stopColor="#183d60" />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={220} height={150} rx={16} fill={`url(#${skyId})`} />
        {/* 부드러운 구름 + 마당선 */}
        <path d="M22 32 q8 -10 18 -4 q10 -8 20 2 q8 0 6 8 h-46 q-4 -5 2 -6z" fill="#fff" opacity={0.8} />
        <path d="M158 26 q7 -8 15 -3 q8 -6 16 2 q6 0 4 6 h-37 q-3 -4 2 -5z" fill="#fff" opacity={0.75} />
        <rect x={0} y={114} width={220} height={36} fill="#e8cfa0" />
        <line x1={0} y1={114} x2={220} y2={114} stroke="#d1b17a" strokeWidth={2} />
        {/* 항아리 그림자 */}
        <ellipse cx={126} cy={136} rx={48} ry={8} fill="rgba(75,45,15,.26)" />
        {/* 들어간 화살들 (입구 뒤 레이어) */}
        {[
          { dx: -11, dy: -40, rot: -11 },
          { dx: 0, dy: -48, rot: 2 },
          { dx: 11, dy: -39, rot: 12 },
        ].map((a, i) => (
          <g key={i} transform={`translate(${126 + a.dx} 54) rotate(${a.rot})`}>
            <line x1={0} y1={4} x2={0} y2={a.dy} stroke="#7d4a1e" strokeWidth={4.2} strokeLinecap="round" />
            <line x1={-1} y1={2} x2={-1} y2={a.dy + 2} stroke="#c88d52" strokeWidth={1.3} strokeLinecap="round" />
            {/* 깃털 */}
            <path d={`M0 ${a.dy + 1} l-6 8 l6 -3 l6 3 z`} fill="#f2b632" stroke="#b87d14" strokeWidth={0.9} />
            <path d={`M0 ${a.dy - 4} l-5 7 l5 -2 l5 2 z`} fill="#e04f43" />
          </g>
        ))}
        {/* 청자/청화 항아리 쌍이(양귀) */}
        <rect x={85} y={56} width={15} height={24} rx={6} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={2.5} />
        <ellipse cx={92.5} cy={58} rx={4.5} ry={2.2} fill="#102840" />
        <rect x={152} y={56} width={15} height={24} rx={6} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={2.5} />
        <ellipse cx={159.5} cy={58} rx={4.5} ry={2.2} fill="#102840" />
        {/* 항아리 몸통 */}
        <path
          d="M104 52 Q95 72 91 102 Q89 131 126 135 Q163 131 161 102 Q157 72 148 52 Z"
          fill={`url(#${potId})`}
          stroke="#173a5c"
          strokeWidth={3.2}
        />
        {/* 도자기 광택 */}
        <path d="M108 64 Q101 86 102 112" fill="none" stroke="rgba(255,255,255,.38)" strokeWidth={5} strokeLinecap="round" />
        {/* 전통 금띠 & 연꽃/태극 문양 */}
        <path d="M97 86 Q126 95 155 86" fill="none" stroke="#f5cf6b" strokeWidth={2.4} opacity={0.9} />
        <path d="M94 110 Q126 119 158 110" fill="none" stroke="#f5cf6b" strokeWidth={2} opacity={0.8} />
        <circle cx={126} cy={99} r={11} fill="#fff4d6" stroke="#f2b632" strokeWidth={2} />
        <path d="M126 88 A11 11 0 0 1 126 110 A5.5 5.5 0 0 1 126 99 A5.5 5.5 0 0 0 126 88Z" fill="#d1453b" />
        <path d="M126 110 A11 11 0 0 1 126 88 A5.5 5.5 0 0 1 126 99 A5.5 5.5 0 0 0 126 110Z" fill="#2c63b8" />
        {/* 항아리 입구 테두리 */}
        <rect x={102} y={44} width={48} height={12} rx={6} fill={`url(#${rimId})`} stroke="#173a5c" strokeWidth={2.8} />
        <ellipse cx={126} cy={47} rx={19} ry={3.4} fill="#0e253b" />
        {/* 날아오는 화살 + 포물선 궤적 */}
        <path d="M16 104 Q48 52 88 46" fill="none" stroke="#d1453b" strokeWidth={2.2} strokeDasharray="4 5" opacity={0.7} />
        <g transform="translate(36 66) rotate(-26)">
          <line x1={-6} y1={0} x2={44} y2={0} stroke="#7d4a1e" strokeWidth={4.5} strokeLinecap="round" />
          <line x1={-4} y1={-1.2} x2={40} y2={-1.2} stroke="#d19a5e" strokeWidth={1.3} strokeLinecap="round" />
          <rect x={32} y={-2.5} width={6} height={5} rx={1} fill="#d1453b" />
          <path d="M38 -6 L54 0 L38 6 Z" fill="#d1453b" stroke="#8c231b" strokeWidth={1.2} />
          <path d="M-2 0 l-10 -7 l4 7 l-4 7 z" fill="#f2b632" stroke="#b87d14" strokeWidth={0.9} />
          <path d="M4 0 l-8 -6 l3 6 l-3 6 z" fill="#e04f43" />
        </g>
        <path d="M93 34 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" fill="#f2b632" />
      </svg>
    );
  }

  // 산가지놀이
  const bgId = `sbg-${uid}`;
  const feltId = `sflt-${uid}`;
  return (
    <svg viewBox="0 0 220 150" className="game-art" aria-hidden>
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fdeaea" />
          <stop offset="100%" stopColor="#f5d2d2" />
        </linearGradient>
        <radialGradient id={feltId} cx="35%" cy="25%" r="80%">
          <stop offset="0%" stopColor="#468454" />
          <stop offset="70%" stopColor="#2e603a" />
          <stop offset="100%" stopColor="#21482b" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={220} height={150} rx={16} fill={`url(#${bgId})`} />
      {/* 나무판 그림자 + 펠트 보드 */}
      <rect x={18} y={16} width={186} height={122} rx={15} fill="rgba(75,40,18,.24)" />
      <rect x={15} y={12} width={186} height={122} rx={15} fill={`url(#${feltId})`} stroke="#7a4c21" strokeWidth={6} />
      <rect x={22} y={19} width={172} height={108} rx={9} fill="none" stroke="rgba(255,235,180,.28)" strokeWidth={1.6} />
      {/* 산가지 삼각형 도형 (그림자 + 테두리 + 몸통 + 대나무 하이라이트) */}
      {[
        [62, 42, 108, 42],
        [62, 42, 85, 79],
        [108, 42, 85, 79],
        [108, 42, 154, 42],
        [154, 42, 131, 79],
        [108, 42, 131, 79],
        [85, 79, 131, 79],
        [85, 79, 108, 116],
        [131, 79, 108, 116],
      ].map(([x1, y1, x2, y2], i) => (
        <g key={i}>
          <line x1={x1 + 2} y1={y1 + 3.5} x2={x2 + 2} y2={y2 + 3.5} stroke="rgba(0,0,0,.32)" strokeWidth={9.5} strokeLinecap="round" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6b3e17" strokeWidth={9.2} strokeLinecap="round" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f3cf92" strokeWidth={6.4} strokeLinecap="round" />
          <line x1={x1} y1={y1 - 1} x2={x2} y2={y2 - 1} stroke="#fff2cf" strokeWidth={1.8} strokeLinecap="round" opacity={0.75} />
        </g>
      ))}
      {/* 반짝이는 퍼즐 힌트 별 */}
      <path d="M174 36 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5z" fill="#ffe169" />
      <circle cx={42} cy={104} r={3} fill="#ffe169" opacity={0.85} />
    </svg>
  );
}
