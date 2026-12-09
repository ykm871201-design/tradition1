/** 공통 화면 부품: 상단 메뉴, 모달, 놀이 방법, 축하 효과, 알림 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { onSoundChange, play, setSound, soundOn } from '../lib/sound';
import { HOWTO } from '../content/howto';
import type { GameId } from '../../shared/rooms';
import { GameArt } from './GameArt';

export function useSoundOn() {
  const [on, setOn] = useState(soundOn());
  useEffect(() => {
    const off = onSoundChange(setOn);
    return () => {
      off();
    };
  }, []);
  return on;
}

export function SoundButton() {
  const on = useSoundOn();
  return (
    <button className="icon-btn" onClick={() => setSound(!on)} aria-label={on ? '소리 끄기' : '소리 켜기'} title={on ? '소리 끄기' : '소리 켜기'}>
      <span aria-hidden>{on ? '🔊' : '🔇'}</span>
      <small>{on ? '소리 켬' : '소리 끔'}</small>
    </button>
  );
}

export function TopBar({
  title,
  game,
  onRestart,
  restartLabel = '다시 시작',
  restartDisabled,
  onHome,
  extra,
}: {
  title: string;
  game?: GameId;
  onRestart?: () => void;
  restartLabel?: string;
  restartDisabled?: boolean;
  onHome?: () => void;
  extra?: ReactNode;
}) {
  const nav = useNavigate();
  const [howto, setHowto] = useState(false);
  return (
    <header className="topbar">
      <button
        className="icon-btn"
        onClick={() => {
          play('click');
          if (onHome) onHome();
          else nav('/');
        }}
        aria-label="홈으로"
      >
        <span aria-hidden>🏠</span>
        <small>홈으로</small>
      </button>
      <h1 className="topbar-title">{title}</h1>
      <div className="topbar-right">
        {extra}
        {game && (
          <button className="icon-btn" onClick={() => setHowto(true)} aria-label="놀이 방법">
            <span aria-hidden>📜</span>
            <small>놀이 방법</small>
          </button>
        )}
        {onRestart && (
          <button
            className="icon-btn"
            disabled={restartDisabled}
            onClick={() => {
              play('click');
              onRestart();
            }}
            aria-label={restartLabel}
            title={restartDisabled ? '방장만 할 수 있어요' : restartLabel}
          >
            <span aria-hidden>🔄</span>
            <small>{restartLabel}</small>
          </button>
        )}
        <SoundButton />
      </div>
      {howto && game && <HowToModal game={game} onClose={() => setHowto(false)} />}
    </header>
  );
}

export function Modal({ children, onClose, wide }: { children: ReactNode; onClose?: () => void; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose} role="dialog" aria-modal>
      <div className={'modal' + (wide ? ' wide' : '')} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function HowToModal({ game, onClose }: { game: GameId; onClose: () => void }) {
  const h = HOWTO[game];
  return (
    <Modal onClose={onClose} wide>
      <div className="howto">
        <div className="howto-head">
          <GameArt game={game} />
          <div>
            <h2>{h.name} 놀이 방법</h2>
            <p className="howto-what">{h.what}</p>
          </div>
        </div>
        <section>
          <h3>📜 옛날에는 이렇게 놀았어요</h3>
          <p>{h.history}</p>
        </section>
        <section>
          <h3>🎯 이렇게 놀아요</h3>
          <ol>
            {h.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>
        <section>
          <h3>🏆 이기는 방법</h3>
          <p>{h.win}</p>
        </section>
        <section className="howto-changed">
          <h3>✏️ 수업용으로 바꾼 규칙</h3>
          <ul>
            {h.changed.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
        <button className="btn primary big" onClick={onClose}>
          알겠어요!
        </button>
      </div>
    </Modal>
  );
}

const CONFETTI_COLORS = ['#d1453b', '#3c6bc4', '#f2b632', '#3a9a5b', '#e94e77', '#7b61c9'];

export function Confetti({ count = 60 }: { count?: number }) {
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      dur: 2.2 + Math.random() * 1.8,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 8 + Math.random() * 8,
      round: Math.random() < 0.4,
    })),
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            background: p.color,
            width: p.size,
            height: p.round ? p.size : p.size * 0.5,
            borderRadius: p.round ? '50%' : 2,
          }}
        />
      ))}
    </div>
  );
}

export function Toast({ text, kind = 'info' }: { text: string | null; kind?: 'info' | 'error' | 'good' }) {
  if (!text) return null;
  return <div className={`toast ${kind}`}>{text}</div>;
}

/** 잠깐 보였다가 사라지는 알림 */
export function useFlash(ms = 2200) {
  const [msg, setMsg] = useState<{ text: string; kind: 'info' | 'error' | 'good'; id: number } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), ms);
    return () => clearTimeout(t);
  }, [msg, ms]);
  return {
    flash: msg,
    show: (text: string, kind: 'info' | 'error' | 'good' = 'info') => setMsg({ text, kind, id: Date.now() }),
  };
}

export function ConnectionBanner({ connected, loaded }: { connected: boolean; loaded: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (connected || !loaded) {
      setShow(false);
      return;
    }
    const t = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(t);
  }, [connected, loaded]);
  if (!show) return null;
  return <div className="conn-banner">📡 인터넷 연결이 잠깐 끊겼어요. 다시 연결하는 중이에요…</div>;
}
