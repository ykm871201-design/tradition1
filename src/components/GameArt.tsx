/** 놀이별 대표 그림 (SVG) */
import type { GameId } from '../../shared/rooms';

export function YutStick({ flat, x = 0, y = 0, w = 22, h = 120, rotate = 0 }: { flat: boolean; x?: number; y?: number; w?: number; h?: number; rotate?: number }) {
  // flat=true 이면 평평한 면(배, 밝은색)이 위, false 면 둥근 면(등, 무늬)이 위
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x={-w / 2 + 2} y={-h / 2 + 4} width={w} height={h} rx={w / 2} fill="rgba(60,30,10,.25)" />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 2} fill={flat ? '#f7deb0' : '#b86b2b'} stroke="#7a4317" strokeWidth={2.5} />
      {flat ? (
        <>
          <line x1={0} y1={-h / 2 + 10} x2={0} y2={h / 2 - 10} stroke="#e3c08a" strokeWidth={2} />
          <rect x={-w / 2 + 4} y={-h / 2 + 6} width={w - 8} height={h - 12} rx={(w - 8) / 2} fill="none" stroke="#efcf9c" strokeWidth={2} />
        </>
      ) : (
        <>
          {[-0.3, 0, 0.3].map((k) => (
            <g key={k} transform={`translate(0 ${k * h})`}>
              <path d={`M${-w / 2 + 4} -5 L${w / 2 - 4} 5 M${-w / 2 + 4} 5 L${w / 2 - 4} -5`} stroke="#5a2e0e" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          ))}
          <rect x={-w / 2 + 3} y={-h / 2 + 4} width={4} height={h - 8} rx={2} fill="#d58a45" opacity={0.6} />
        </>
      )}
    </g>
  );
}

export function GameArt({ game }: { game: GameId }) {
  if (game === 'yut')
    return (
      <svg viewBox="0 0 200 140" className="game-art">
        <rect x={20} y={14} width={110} height={110} rx={8} fill="#f3dcae" stroke="#9b6a3a" strokeWidth={4} />
        <path d="M30 24 L120 114 M120 24 L30 114" stroke="#9b6a3a" strokeWidth={2} strokeDasharray="2 6" />
        {[30, 48, 66, 84, 102, 120].map((v) => (
          <g key={v}>
            <circle cx={v} cy={24} r={4} fill="#9b6a3a" />
            <circle cx={v} cy={114} r={4} fill="#9b6a3a" />
            <circle cx={30} cy={v - 6} r={4} fill="#9b6a3a" />
            <circle cx={120} cy={v - 6} r={4} fill="#9b6a3a" />
          </g>
        ))}
        <circle cx={75} cy={69} r={8} fill="#d1453b" />
        <YutStick flat x={150} y={66} w={16} h={92} rotate={-18} />
        <YutStick flat={false} x={168} y={72} w={16} h={92} rotate={8} />
        <YutStick flat x={184} y={64} w={16} h={92} rotate={22} />
        <circle cx={48} cy={24} r={8} fill="#3c6bc4" stroke="#fff" strokeWidth={2} />
        <circle cx={120} cy={60} r={8} fill="#d1453b" stroke="#fff" strokeWidth={2} />
      </svg>
    );
  if (game === 'gonu')
    return (
      <svg viewBox="0 0 200 140" className="game-art">
        <rect x={40} y={8} width={120} height={124} rx={10} fill="#e8c48e" stroke="#8a5a2b" strokeWidth={4} />
        <circle cx={100} cy={70} r={44} fill="none" stroke="#6b3f17" strokeWidth={4} />
        <path d="M100 26 V114 M56 70 H144" stroke="#6b3f17" strokeWidth={4} />
        <circle cx={100} cy={26} r={11} fill="#3c6bc4" stroke="#fff" strokeWidth={3} />
        <circle cx={56} cy={70} r={11} fill="#3c6bc4" stroke="#fff" strokeWidth={3} />
        <circle cx={144} cy={70} r={11} fill="#d1453b" stroke="#fff" strokeWidth={3} />
        <circle cx={100} cy={114} r={11} fill="#d1453b" stroke="#fff" strokeWidth={3} />
        <circle cx={100} cy={70} r={7} fill="#6b3f17" />
      </svg>
    );
  if (game === 'tuho')
    return (
      <svg viewBox="0 0 200 140" className="game-art">
        <ellipse cx={100} cy={128} rx={60} ry={8} fill="rgba(80,50,20,.25)" />
        <path d="M78 40 Q70 60 66 92 Q64 122 100 126 Q136 122 134 92 Q130 60 122 40 Z" fill="#3e7fb5" stroke="#21507a" strokeWidth={4} />
        <rect x={80} y={30} width={40} height={12} rx={4} fill="#2c6597" stroke="#21507a" strokeWidth={3} />
        <rect x={56} y={46} width={16} height={26} rx={6} fill="#3e7fb5" stroke="#21507a" strokeWidth={3} />
        <rect x={128} y={46} width={16} height={26} rx={6} fill="#3e7fb5" stroke="#21507a" strokeWidth={3} />
        <path d="M84 80 q16 -14 32 0 q-16 14 -32 0z" fill="#f2b632" />
        <circle cx={100} cy={80} r={5} fill="#d1453b" />
        {[[-14, -40], [0, -48], [14, -38]].map(([dx, dy], i) => (
          <g key={i} transform={`translate(${100 + dx} ${36}) rotate(${dx / 2})`}>
            <line x1={0} y1={0} x2={0} y2={dy} stroke="#8a5a2b" strokeWidth={4} strokeLinecap="round" />
            <path d={`M-5 ${dy + 6} L0 ${dy - 6} L5 ${dy + 6}Z`} fill="#d1453b" />
          </g>
        ))}
        <g transform="translate(26 60) rotate(-35)">
          <line x1={0} y1={0} x2={46} y2={0} stroke="#8a5a2b" strokeWidth={4} strokeLinecap="round" />
          <path d="M46 -6 L58 0 L46 6Z" fill="#d1453b" />
          <path d="M0 0 l-8 -6 M0 0 l-8 6" stroke="#f2b632" strokeWidth={3} />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 200 140" className="game-art">
      <rect x={14} y={10} width={172} height={120} rx={12} fill="#2f5d3a" stroke="#6b3f17" strokeWidth={6} />
      {[
        [60, 40, 100, 40],
        [60, 40, 80, 75],
        [100, 40, 80, 75],
        [100, 40, 140, 40],
        [140, 40, 120, 75],
        [100, 40, 120, 75],
        [80, 75, 120, 75],
        [80, 75, 100, 110],
        [120, 75, 100, 110],
      ].map(([x1, y1, x2, y2], i) => (
        <g key={i}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6b3f17" strokeWidth={9} strokeLinecap="round" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f0c98a" strokeWidth={6} strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}
