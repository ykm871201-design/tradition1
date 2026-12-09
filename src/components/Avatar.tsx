/** 한복 캐릭터와 전통 동물 친구들 (SVG, 외부 이미지 없음) */
import { useId } from 'react';

export const AVATAR_NAMES = ['도령', '아씨', '호랑이', '토끼', '까치', '해치', '거북이', '도깨비'];

function Face({ cx = 50, cy = 52, blush = true, smile = true }: { cx?: number; cy?: number; blush?: boolean; smile?: boolean }) {
  return (
    <g>
      <circle cx={cx - 11} cy={cy} r={3.8} fill="#36241a" />
      <circle cx={cx + 11} cy={cy} r={3.8} fill="#36241a" />
      <circle cx={cx - 9.8} cy={cy - 1.3} r={1.35} fill="#fff" />
      <circle cx={cx + 12.2} cy={cy - 1.3} r={1.35} fill="#fff" />
      <circle cx={cx - 12.1} cy={cy + 1.2} r={0.7} fill="#fff" opacity={0.7} />
      <circle cx={cx + 9.9} cy={cy + 1.2} r={0.7} fill="#fff" opacity={0.7} />
      {smile && (
        <path
          d={`M${cx - 5.5} ${cy + 8} Q${cx} ${cy + 13.5} ${cx + 5.5} ${cy + 8}`}
          stroke="#462b1c"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
      )}
      {blush && (
        <>
          <ellipse cx={cx - 18.5} cy={cy + 6.5} rx={5.2} ry={3.1} fill="#ff8e98" opacity={0.62} />
          <ellipse cx={cx + 18.5} cy={cy + 6.5} rx={5.2} ry={3.1} fill="#ff8e98" opacity={0.62} />
        </>
      )}
    </g>
  );
}

function Hanbok({
  color,
  shade,
  collar = '#fff',
  tie = '#e0483e',
}: {
  color: string;
  shade?: string;
  collar?: string;
  tie?: string;
}) {
  return (
    <g>
      <path d="M15 101 Q20 77 50 75 Q80 77 85 101 Z" fill={color} />
      {shade && <path d="M50 75 Q80 77 85 101 L50 101 Z" fill={shade} opacity={0.22} />}
      {/* 깃과 동정 */}
      <path d="M38 76 L50 93 L62 76" stroke={collar} strokeWidth={5.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M40 76 L50 91 L60 76" stroke="rgba(60,30,10,.12)" strokeWidth={1.2} fill="none" />
      {/* 옷고름 */}
      <circle cx={50} cy={90} r={3} fill={tie} />
      <path d="M50 90 q-9 3 -12 11 M50 90 q6 5 5 11" stroke={tie} strokeWidth={3.8} fill="none" strokeLinecap="round" />
    </g>
  );
}

export function AvatarArt({ id }: { id: number }) {
  switch (id) {
    case 0: // 도령: 금박 복건, 푸른 쾌자/저고리
      return (
        <>
          <Hanbok color="#457bd1" shade="#1d4282" collar="#fffef8" tie="#d9443b" />
          {/* 귀 */}
          <circle cx={23} cy={52} r={5} fill="#f7cfa2" />
          <circle cx={77} cy={52} r={5} fill="#f7cfa2" />
          {/* 얼굴 */}
          <circle cx={50} cy={51} r={26.5} fill="#ffe1be" />
          <path d="M31 66 Q50 78 69 66" fill="none" stroke="#f2be8c" strokeWidth={2} opacity={0.55} />
          {/* 복건(유건) + 금박 장식 */}
          <path d="M21 46 Q23 15 50 14 Q77 15 79 46 Q64 35 50 37 Q36 35 21 46Z" fill="#2a2d3e" />
          <path d="M29 22 Q50 2 71 22 Q60 18 50 19 Q40 18 29 22Z" fill="#1f2230" />
          <path d="M26 42 Q50 31 74 42" fill="none" stroke="#f2c44d" strokeWidth={2.2} strokeLinecap="round" opacity={0.9} />
          <circle cx={50} cy={25} r={3.2} fill="#f2c44d" />
          <Face cy={53} />
        </>
      );
    case 1: // 아씨: 댕기머리, 노랑 저고리·분홍 고름, 꽃장식
      return (
        <>
          <Hanbok color="#f5c342" shade="#c98e14" collar="#fff" tie="#e94e77" />
          {/* 뒷머리 + 댕기 */}
          <path d="M19 55 Q15 17 50 15 Q85 17 81 55 Q81 67 74 71 L74 46 Q50 40 26 46 L26 71 Q19 67 19 55Z" fill="#2b2120" />
          <path d="M74 66 q10 10 4 24 l-7 -4 q4 -9 -3 -17z" fill="#e94e77" />
          <path d="M74 68 q6 8 3 18" stroke="#ffd2df" strokeWidth={1.6} fill="none" strokeLinecap="round" />
          {/* 얼굴 */}
          <circle cx={50} cy={53} r={24.5} fill="#ffe1be" />
          {/* 앞머리 + 윤기 */}
          <path d="M25 48 Q30 23 50 23 Q70 23 75 48 Q62 35 50 36 Q38 35 25 48Z" fill="#2b2120" />
          <path d="M35 30 Q43 26 51 28" stroke="#5b4a48" strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.65} />
          {/* 꽃 머리장식 */}
          <g transform="translate(73 30)">
            <circle cx={0} cy={-3.5} r={3} fill="#ff7aa2" />
            <circle cx={3.5} cy={0} r={3} fill="#ff7aa2" />
            <circle cx={0} cy={3.5} r={3} fill="#ff7aa2" />
            <circle cx={-3.5} cy={0} r={3} fill="#ff7aa2" />
            <circle cx={0} cy={0} r={2.2} fill="#ffe066" />
          </g>
          <Face cy={54} />
        </>
      );
    case 2: // 호랑이: 민화 느낌의 늠름하고 귀여운 아기 호랑이
      return (
        <>
          <Hanbok color="#d4473c" shade="#8f2119" collar="#fce5a6" tie="#3c6bc4" />
          <circle cx={26} cy={27} r={10.5} fill="#ef9228" />
          <circle cx={74} cy={27} r={10.5} fill="#ef9228" />
          <circle cx={26} cy={27} r={5.4} fill="#ffd9a8" />
          <circle cx={74} cy={27} r={5.4} fill="#ffd9a8" />
          <circle cx={50} cy={51} r={28.5} fill="#f7a43b" />
          <ellipse cx={50} cy={63} rx={15.5} ry={11} fill="#fff5e2" />
          {/* 이마 王 무늬 & 볼 줄무늬 */}
          <path
            d="M44 27 h12 M45 31 h10 M50 25 v9 M26 42 l9 4 M74 42 l-9 4 M23 53 l10 0 M77 53 l-10 0"
            stroke="#422a1b"
            strokeWidth={2.8}
            strokeLinecap="round"
          />
          <ellipse cx={50} cy={57} rx={4.4} ry={3.2} fill="#3d2719" />
          <path d="M50 60 v3 M45 64 q5 3 5 -1 q0 4 5 1" stroke="#3d2719" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Face blush={false} smile={false} cy={49} />
        </>
      );
    case 3: // 토끼: 연두 한복, 폭신한 긴 귀
      return (
        <>
          <Hanbok color="#7cc678" shade="#438740" collar="#fff" tie="#f0759c" />
          <ellipse cx={36} cy={19} rx={7.5} ry={18.5} fill="#fffefb" stroke="#e4d6ca" strokeWidth={2} transform="rotate(-6 36 19)" />
          <ellipse cx={64} cy={19} rx={7.5} ry={18.5} fill="#fffefb" stroke="#e4d6ca" strokeWidth={2} transform="rotate(6 64 19)" />
          <ellipse cx={36} cy={20} rx={3.6} ry={12} fill="#ffbdcc" transform="rotate(-6 36 20)" />
          <ellipse cx={64} cy={20} rx={3.6} ry={12} fill="#ffbdcc" transform="rotate(6 64 20)" />
          <circle cx={50} cy={54} r={25.5} fill="#fffefb" stroke="#e4d6ca" strokeWidth={2} />
          <ellipse cx={50} cy={57.5} rx={2.5} ry={1.8} fill="#f28aa4" />
          <Face cy={52} />
        </>
      );
    case 4: // 까치: 반짝이는 검은 깃털과 흰 배, 노란 부리
      return (
        <>
          <Hanbok color="#4eaec4" shade="#28768c" collar="#fff" tie="#f2b632" />
          {/* 꽁지 깃털 */}
          <path d="M43 22 q7 -11 14 0" stroke="#242e3d" strokeWidth={4.5} fill="none" strokeLinecap="round" />
          <circle cx={50} cy={51} r={27.5} fill="#263244" />
          <path d="M31 35 Q45 25 62 32" stroke="#455a78" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.7} />
          <ellipse cx={50} cy={63} rx={17.5} ry={13.5} fill="#fff" />
          {/* 눈 테두리 + 눈동자 */}
          <circle cx={39} cy={47} r={7.2} fill="#fff" />
          <circle cx={61} cy={47} r={7.2} fill="#fff" />
          <circle cx={40} cy={47.5} r={3.8} fill="#141a24" />
          <circle cx={60} cy={47.5} r={3.8} fill="#141a24" />
          <circle cx={41.2} cy={46} r={1.3} fill="#fff" />
          <circle cx={61.2} cy={46} r={1.3} fill="#fff" />
          {/* 부리 */}
          <path d="M43 56 L50 67 L57 56 Q50 53 43 56 Z" fill="#f4b933" stroke="#c98a12" strokeWidth={1.3} />
        </>
      );
    case 5: // 해치: 비취빛 털과 황금 뿔, 구름 갈기
      return (
        <>
          <Hanbok color="#785ec8" shade="#4b3494" collar="#ffe294" tie="#f2b632" />
          {/* 구름 모양 귀·갈기 */}
          <path d="M19 42 q-7 -15 6 -19 q3 10 11 12z M81 42 q7 -15 -6 -19 q-3 10 -11 12z" fill="#329c82" />
          <path d="M23 59 q-9 6 -4 17 q9 -2 11 -11 M77 59 q9 6 4 17 q-9 -2 -11 -11" fill="#329c82" />
          <circle cx={50} cy={52} r={26.5} fill="#67cfaF" />
          {/* 황금 뿔 */}
          <path d="M50 9 L56.5 27 H43.5 Z" fill="#f5be36" stroke="#c78b14" strokeWidth={1.4} strokeLinejoin="round" />
          <path d="M46.5 21 h7 M48 16 h4" stroke="#fff0b5" strokeWidth={1.4} strokeLinecap="round" />
          <ellipse cx={50} cy={64} rx={13.5} ry={8.5} fill="#cef4e6" />
          <ellipse cx={50} cy={58.5} rx={3.4} ry={2.4} fill="#267360" />
          <Face cy={50} />
        </>
      );
    case 6: // 거북이: 육각 무늬 등껍질 모자, 따뜻한 연두 얼굴
      return (
        <>
          <Hanbok color="#e0783c" shade="#a34917" collar="#fff" tie="#4379ce" />
          <circle cx={50} cy={53} r={26.5} fill="#a0d56c" />
          {/* 등껍질 모자 */}
          <path d="M26 36 Q50 12 74 36 Q62 30 50 31 Q38 30 26 36Z" fill="#529134" stroke="#3c6e24" strokeWidth={1.6} />
          <path d="M36 28 L50 20 L64 28 M50 20 V31" stroke="#89c458" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Face cy={54} />
        </>
      );
    default: // 도깨비: 장난스러운 분홍 얼굴, 줄무늬 황금 뿔, 송곳니
      return (
        <>
          <Hanbok color="#2e8e6a" shade="#1a5c43" collar="#f6c443" tie="#d1453b" />
          {/* 황금 뿔 */}
          <path d="M50 8 L57 27 H43 Z" fill="#f6c13a" stroke="#c28510" strokeWidth={1.4} strokeLinejoin="round" />
          <path d="M46 21 h8 M47.5 16 h5" stroke="#c28510" strokeWidth={1.5} strokeLinecap="round" />
          <circle cx={50} cy={53} r={26.5} fill="#ff8f8f" />
          {/* 곱슬 앞머리 */}
          <path d="M23 42 Q26 21 50 21 Q74 21 77 42 Q66 31 58 34 Q50 29 42 34 Q34 31 23 42Z" fill="#3a281e" />
          <Face cy={52} blush={false} />
          <path d="M42.5 63.5 l2.8 4.4 l2.8 -4.4 M51.9 63.5 l2.8 4.4 l2.8 -4.4" stroke="#fff" strokeWidth={1.6} fill="#fff" strokeLinejoin="round" />
        </>
      );
  }
}

export function Avatar({ id, size = 56, ring, title }: { id: number; size?: number; ring?: string; title?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgId = `avbg-${uid}`;
  return (
    <span className="avatar" style={{ width: size, height: size, borderColor: ring ?? 'transparent' }} title={title ?? AVATAR_NAMES[id]}>
      <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden>
        <defs>
          <radialGradient id={bgId} cx="50%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#fffdf7" />
            <stop offset="100%" stopColor="#f5e3be" />
          </radialGradient>
        </defs>
        <circle cx={50} cy={50} r={50} fill={`url(#${bgId})`} />
        <AvatarArt id={id} />
      </svg>
    </span>
  );
}
