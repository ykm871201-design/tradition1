/** 한복 캐릭터와 전통 동물 친구들 (SVG, 외부 이미지 없음) */
export const AVATAR_NAMES = ['도령', '아씨', '호랑이', '토끼', '까치', '해치', '거북이', '도깨비'];

function Face({ cx = 50, cy = 52, blush = true }: { cx?: number; cy?: number; blush?: boolean }) {
  return (
    <g>
      <circle cx={cx - 11} cy={cy} r={3.6} fill="#3b2a20" />
      <circle cx={cx + 11} cy={cy} r={3.6} fill="#3b2a20" />
      <circle cx={cx - 10} cy={cy - 1.2} r={1.1} fill="#fff" />
      <circle cx={cx + 12} cy={cy - 1.2} r={1.1} fill="#fff" />
      <path d={`M${cx - 5} ${cy + 8} Q${cx} ${cy + 13} ${cx + 5} ${cy + 8}`} stroke="#3b2a20" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      {blush && (
        <>
          <ellipse cx={cx - 19} cy={cy + 7} rx={5} ry={3} fill="#ff9aa2" opacity={0.7} />
          <ellipse cx={cx + 19} cy={cy + 7} rx={5} ry={3} fill="#ff9aa2" opacity={0.7} />
        </>
      )}
    </g>
  );
}

function Hanbok({ color, collar = '#fff', tie = '#e0483e' }: { color: string; collar?: string; tie?: string }) {
  return (
    <g>
      <path d="M18 100 Q22 78 50 76 Q78 78 82 100 Z" fill={color} />
      <path d="M40 77 L50 92 L60 77" stroke={collar} strokeWidth={5} fill="none" strokeLinejoin="round" />
      <path d="M50 90 q-9 4 -12 12 M50 90 q6 6 4 12" stroke={tie} strokeWidth={4} fill="none" strokeLinecap="round" />
    </g>
  );
}

export function AvatarArt({ id }: { id: number }) {
  switch (id) {
    case 0: // 도령: 복건, 파란 저고리
      return (
        <>
          <Hanbok color="#4a7fd0" />
          <circle cx={50} cy={50} r={27} fill="#ffe0bd" />
          <path d="M22 45 Q24 16 50 15 Q76 16 78 45 Q64 34 50 36 Q36 34 22 45Z" fill="#2b2b3a" />
          <path d="M30 22 Q50 2 70 22 Q60 18 50 19 Q40 18 30 22Z" fill="#2b2b3a" />
          <Face />
        </>
      );
    case 1: // 아씨: 댕기머리, 노랑·분홍 한복
      return (
        <>
          <Hanbok color="#f6c443" collar="#fff" tie="#e94e77" />
          <path d="M20 54 Q16 18 50 16 Q84 18 80 54 Q80 66 74 70 L74 46 Q50 40 26 46 L26 70 Q20 66 20 54Z" fill="#2a2120" />
          <circle cx={50} cy={52} r={25} fill="#ffe0bd" />
          <path d="M25 47 Q30 24 50 24 Q70 24 75 47 Q62 34 50 35 Q38 34 25 47Z" fill="#2a2120" />
          <path d="M76 66 q8 10 2 22 l-6 -4 q4 -8 -2 -16z" fill="#e94e77" />
          <circle cx={73} cy={30} r={4} fill="#e94e77" />
          <Face />
        </>
      );
    case 2: // 호랑이
      return (
        <>
          <Hanbok color="#d1453b" collar="#fbe3a2" tie="#3c6bc4" />
          <circle cx={27} cy={27} r={10} fill="#f29a2e" />
          <circle cx={73} cy={27} r={10} fill="#f29a2e" />
          <circle cx={27} cy={27} r={5} fill="#ffd7a3" />
          <circle cx={73} cy={27} r={5} fill="#ffd7a3" />
          <circle cx={50} cy={50} r={29} fill="#f6a23a" />
          <path d="M50 22 l-4 10 h8z M30 36 l10 5 M70 36 l-10 5 M24 54 l10 0 M76 54 l-10 0" stroke="#3b2a20" strokeWidth={3} strokeLinecap="round" />
          <ellipse cx={50} cy={62} rx={14} ry={10} fill="#fff4e0" />
          <ellipse cx={50} cy={57} rx={4} ry={3} fill="#3b2a20" />
          <Face blush={false} cy={50} />
        </>
      );
    case 3: // 토끼
      return (
        <>
          <Hanbok color="#8fd18b" collar="#fff" tie="#f07fa0" />
          <ellipse cx={37} cy={18} rx={7} ry={18} fill="#fff" stroke="#e8dcd2" strokeWidth={2} />
          <ellipse cx={63} cy={18} rx={7} ry={18} fill="#fff" stroke="#e8dcd2" strokeWidth={2} />
          <ellipse cx={37} cy={19} rx={3} ry={12} fill="#ffc4d1" />
          <ellipse cx={63} cy={19} rx={3} ry={12} fill="#ffc4d1" />
          <circle cx={50} cy={54} r={26} fill="#fff" stroke="#e8dcd2" strokeWidth={2} />
          <Face cy={53} />
        </>
      );
    case 4: // 까치
      return (
        <>
          <Hanbok color="#5bb5c9" collar="#fff" tie="#f2b632" />
          <circle cx={50} cy={50} r={28} fill="#26303f" />
          <ellipse cx={50} cy={62} rx={17} ry={13} fill="#fff" />
          <path d="M44 56 L50 66 L56 56Z" fill="#f2b632" />
          <circle cx={39} cy={47} r={7} fill="#fff" />
          <circle cx={61} cy={47} r={7} fill="#fff" />
          <circle cx={40} cy={48} r={3.6} fill="#111" />
          <circle cx={62} cy={48} r={3.6} fill="#111" />
          <path d="M44 22 q6 -10 12 0" stroke="#26303f" strokeWidth={4} fill="none" />
        </>
      );
    case 5: // 해치
      return (
        <>
          <Hanbok color="#7b61c9" collar="#ffe08a" tie="#f2b632" />
          <path d="M50 10 l6 16 h-12z" fill="#f2b632" />
          <path d="M20 40 q-6 -14 6 -18 q2 10 10 12z M80 40 q6 -14 -6 -18 q-2 10 -10 12z" fill="#3aa58a" />
          <circle cx={50} cy={52} r={27} fill="#69d0b0" />
          <path d="M24 60 q-8 6 -4 16 q8 -2 10 -10 M76 60 q8 6 4 16 q-8 -2 -10 -10" fill="#3aa58a" />
          <ellipse cx={50} cy={64} rx={13} ry={8} fill="#c8f2e2" />
          <Face cy={50} />
        </>
      );
    case 6: // 거북이
      return (
        <>
          <Hanbok color="#e07a3f" collar="#fff" tie="#4a7fd0" />
          <circle cx={50} cy={52} r={27} fill="#9fd36b" />
          <path d="M30 30 Q50 14 70 30 Q60 26 50 27 Q40 26 30 30Z" fill="#5f9e3c" />
          <path d="M38 22 l12 -6 l12 6" stroke="#5f9e3c" strokeWidth={4} fill="none" />
          <Face cy={53} />
        </>
      );
    default: // 도깨비
      return (
        <>
          <Hanbok color="#2f8f6b" collar="#f6c443" tie="#d1453b" />
          <path d="M50 8 l6 18 h-12z" fill="#f6c443" />
          <circle cx={50} cy={52} r={27} fill="#ff8f8f" />
          <path d="M24 40 Q26 22 50 22 Q74 22 76 40 Q64 30 50 32 Q36 30 24 40Z" fill="#3b2a20" />
          <Face cy={52} blush={false} />
          <path d="M42 64 l3 4 l3 -4 M52 64 l3 4 l3 -4" stroke="#fff" strokeWidth={2} fill="#fff" />
        </>
      );
  }
}

export function Avatar({ id, size = 56, ring, title }: { id: number; size?: number; ring?: string; title?: string }) {
  return (
    <span className="avatar" style={{ width: size, height: size, borderColor: ring ?? 'transparent' }} title={title ?? AVATAR_NAMES[id]}>
      <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden>
        <circle cx={50} cy={50} r={50} fill="#fff7e6" />
        <AvatarArt id={id} />
      </svg>
    </span>
  );
}
