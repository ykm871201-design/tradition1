import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from './Avatar';
import { Confetti } from './ui';
import { CHEERS } from '../content/howto';
import { play } from '../lib/sound';
import { TEAM_NAMES } from '../../shared/rooms';

export interface ResultRowView {
  uid: string;
  name: string;
  avatar: number;
  rank: number;
  score: string;
  team?: number;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export function ResultScreen({
  title,
  rows,
  myUid,
  onRematch,
  rematchLabel = '같은 친구와 다시 대결',
  rematchDisabled,
  rematchNote,
  extraButton,
  onExit,
  waitingNote,
  onClose,
}: {
  title: string;
  rows: ResultRowView[];
  myUid?: string;
  onRematch?: () => void;
  rematchLabel?: string;
  rematchDisabled?: boolean;
  rematchNote?: string;
  extraButton?: { label: string; onClick: () => void };
  onExit?: () => void | Promise<void>;
  /** 선생님 수업 방: 다시 하기·나가기 대신 안내만 보여 준다 */
  waitingNote?: string;
  onClose?: () => void;
}) {
  const nav = useNavigate();
  const [cheer] = useState(() => CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  useEffect(() => {
    play('win');
  }, []);
  return (
    <div className="result-screen">
      <Confetti />
      <div className="result-card">
        <div className="result-banner">🎉</div>
        <h2 className="result-title">{title}</h2>
        <ol className="result-rows">
          {rows.map((r) => (
            <li key={r.uid} className={'result-row' + (r.uid === myUid ? ' me' : '') + (r.rank === 1 ? ' first' : '')}>
              <span className="medal">{MEDALS[r.rank - 1] ?? `${r.rank}등`}</span>
              <Avatar id={r.avatar} size={52} />
              <span className="result-name">
                {r.name}
                {r.uid === myUid && <em> (나)</em>}
                {r.team !== undefined && <span className={`team-tag t${r.team}`}>{TEAM_NAMES[r.team]}</span>}
              </span>
              <span className="result-score">{r.score}</span>
            </li>
          ))}
        </ol>
        <p className="cheer">💬 {cheer}</p>
        <div className="result-buttons">
          {waitingNote && <p className="waiting-note">{waitingNote}</p>}
          {onRematch && (
            <button className="btn primary big" onClick={onRematch} disabled={rematchDisabled}>
              🔁 {rematchLabel}
            </button>
          )}
          {onRematch && rematchNote && <p className="note">{rematchNote}</p>}
          {extraButton && (
            <button className="btn" onClick={extraButton.onClick}>
              {extraButton.label}
            </button>
          )}
          {onClose && (
            <button className="btn" onClick={onClose}>
              👀 놀이판 다시 보기
            </button>
          )}
          {!waitingNote && (
            <div className="row-btns">
              <button className="btn" onClick={async () => { await onExit?.(); nav('/#games'); }}>
                🎲 다른 전통놀이 선택
              </button>
              <button className="btn" onClick={async () => { await onExit?.(); nav('/'); }}>
                🏠 홈으로
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
