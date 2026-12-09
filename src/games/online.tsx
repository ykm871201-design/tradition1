/** 친구와 대결 화면들 (서버 상태를 받아 그리고, 행동은 서버에 요청) */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Player, Room } from '../../shared/rooms';
import { normalizeYut, type YutState } from '../../shared/yut';
import { normalizeGonu, type GonuState } from '../../shared/gonu';
import { normalizeTuho, TUHO_ARROWS, type TuhoState } from '../../shared/tuho';
import { normalizeSangaji, type SangajiState } from '../../shared/sangajiGame';
import { puzzleById } from '../../shared/sangaji';
import { callApi, newActionId } from '../lib/api';
import { play } from '../lib/sound';
import { YutView } from './yut/YutView';
import { GonuView } from './gonu/GonuView';
import { TuhoField } from './tuho/TuhoField';
import { SangajiPlayer } from './sangaji/SangajiPlayer';
import { Avatar } from '../components/Avatar';
import { isOnlineNow } from '../pages/Lobby';
import { LEVEL_NAMES } from './sangaji/SangajiSolo';

export interface OnlineProps {
  roomId: string;
  room: Room;
  players: Record<string, Player>;
  uid: string;
  raw: any;
  now: number; // 서버 기준 현재 시각
  onError: (msg: string) => void;
}

function useAction(roomId: string, onError: (m: string) => void) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const send = useCallback(
    async (type: string, payload: Record<string, unknown> = {}) => {
      if (busyRef.current) return null; // 중복 터치 막기
      busyRef.current = true;
      setBusy(true);
      try {
        return await callApi({ op: 'action', roomId, actionId: newActionId(), type, ...payload });
      } catch (e: any) {
        if (!/최신|이미 처리/.test(e.message)) {
          play('wrong');
          onError(e.message);
        }
        return null;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [roomId, onError],
  );
  return { send, busy };
}

const nameOf = (players: Record<string, Player>, uid: string) => players[uid]?.name ?? '나간 친구';
const avatarOf = (players: Record<string, Player>, uid: string) => players[uid]?.avatar ?? 0;

function OfflineNotice({ players, uid, label }: { players: Record<string, Player>; uid: string; label?: string }) {
  if (isOnlineNow(players[uid])) return null;
  return <div className="offline-notice">📡 {label ?? nameOf(players, uid)} 친구의 연결을 기다리는 중이에요… (오래 끊기면 차례가 넘어가요)</div>;
}

/* ------------------------------------------------------------------ */

export function YutOnline({ roomId, players, uid, raw, onError }: OnlineProps) {
  const state: YutState = useMemo(() => normalizeYut(structuredClone(raw)), [raw]);
  const { send, busy } = useAction(roomId, onError);
  const me = state.players.indexOf(uid);
  const myTurn = me >= 0 && state.turn === me && !state.finished;
  const turnUid = state.players[state.turn];
  return (
    <>
      <OfflineNotice players={players} uid={turnUid} />
      <YutView
        state={state}
        names={state.players.map((u) => nameOf(players, u))}
        avatars={state.players.map((u) => avatarOf(players, u))}
        mySide={me >= 0 ? state.sideOf[me] : null}
        myTurn={myTurn}
        busy={busy}
        onThrow={() => send('throw', { v: raw.v })}
        onMove={(piece, value) => send('move', { piece, value, v: raw.v })}
        turnLabel={myTurn ? '내 차례' : `${nameOf(players, turnUid)} 차례`}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */

export function GonuOnline({ roomId, players, uid, raw, onError }: OnlineProps) {
  const state: GonuState = useMemo(() => normalizeGonu(structuredClone(raw)), [raw]);
  const { send, busy } = useAction(roomId, onError);
  const seat = state.players.indexOf(uid);
  const mySeat = seat === 0 || seat === 1 ? (seat as 0 | 1) : null;
  return (
    <>
      <OfflineNotice players={players} uid={state.players[state.turn]} />
      <GonuView
        state={state}
        names={state.players.map((u) => nameOf(players, u))}
        avatars={state.players.map((u) => avatarOf(players, u))}
        mySeat={mySeat}
        myTurn={mySeat !== null && state.turn === mySeat && !state.finished}
        busy={busy}
        onMove={(from, to) => send('move', { from, to, v: raw.v })}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */

function Countdown({ startAt, now }: { startAt: number; now: number }) {
  const left = Math.ceil((startAt - now) / 1000);
  const last = useRef(-1);
  useEffect(() => {
    if (left !== last.current && left >= 0 && left <= 3) {
      last.current = left;
      play(left === 0 ? 'go' : 'countdown');
    }
  }, [left]);
  if (now >= startAt) return null;
  return (
    <div className="countdown">
      <span key={left}>{left > 0 ? left : '시작!'}</span>
    </div>
  );
}

function Timer({ endAt, now, total }: { endAt: number; now: number; total: number }) {
  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  const pct = Math.max(0, Math.min(100, ((endAt - now) / (total * 1000)) * 100));
  return (
    <div className={'timer' + (left <= 10 ? ' hurry' : '')}>
      <span>⏰ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
      <span className="timer-bar">
        <span style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function TuhoOnline({ roomId, players, uid, raw, now, onError }: OnlineProps) {
  const state: TuhoState = useMemo(() => normalizeTuho(structuredClone(raw)), [raw]);
  const { send } = useAction(roomId, onError);
  const mine = state.per[uid];
  const serverThrown = mine?.thrown ?? 0;
  // 보낸 화살 수 (낙관적). 서버의 thrown 과 큰 쪽을 다음 화살 번호로 쓴다.
  const [sent, setSent] = useState(serverThrown);
  const [flying, setFlying] = useState(false);
  // 한 번에 한 요청만 보낸다. useAction 은 처리 중이면 보내지 않고 null 을 돌려주므로,
  // 응답 전에 다음 화살을 허용하면 번호만 올라가고 서버와 어긋난다.
  const [pending, setPending] = useState(false);
  const nextIndex = Math.max(serverThrown, sent);
  const started = now >= state.startAt;
  const timeUp = now >= state.endAt;
  const left = TUHO_ARROWS - nextIndex;
  const rows = state.players
    .map((u) => ({ u, score: state.per[u]?.score ?? 0, thrown: state.per[u]?.thrown ?? 0 }))
    .sort((a, b) => b.score - a.score);

  return (
    <div className="tuho-layout online">
      <Countdown startAt={state.startAt} now={now} />
      <div className="tuho-hud">
        <Timer endAt={state.endAt} now={Math.max(now, state.startAt)} total={(state.endAt - state.startAt) / 1000} />
        <div className="hud-box">
          <span>내 점수</span>
          <b>{mine?.score ?? 0}</b>
        </div>
        <div className="hud-box">
          <span>남은 화살</span>
          <b>{left}</b>
          <div className="arrow-icons">
            {Array.from({ length: TUHO_ARROWS }, (_, i) => (
              <i key={i} className={i < nextIndex ? 'used' : ''} />
            ))}
          </div>
        </div>
      </div>
      <div className="tuho-main">
        <TuhoField
          arrowIndex={Math.min(nextIndex, TUHO_ARROWS - 1)}
          arrowsLeft={left}
          inPot={mine?.score ?? 0}
          avatar={avatarOf(players, uid)}
          disabled={!started || timeUp || flying || pending || !mine}
          onThrow={(input) => {
            const index = nextIndex;
            setSent(index + 1);
            setFlying(true);
            setPending(true);
            send('throw', { index, angle: input.angle, power: input.power })
              .then((r) => {
                // 보내지 못했거나 거절됐으면 이 화살 번호로 되돌린다.
                // (응답만 사라지고 서버는 처리했다면 구독으로 받은 thrown 이 더 크므로 그 값을 따른다.
                //  같은 번호로 다시 보내도 서버가 번호를 확인해 두 번 처리하지 않는다)
                if (!r) setSent((s) => Math.min(s, index));
              })
              .finally(() => setPending(false));
          }}
          onLanded={() => setFlying(false)}
        />
        <aside className="scoreboard">
          <h3>실시간 점수</h3>
          <ol>
            {rows.map((r) => (
              <li key={r.u} className={r.u === uid ? 'me' : ''}>
                <Avatar id={avatarOf(players, r.u)} size={36} />
                <span className="sb-name">{nameOf(players, r.u)}</span>
                <b className="sb-score">{r.score}점</b>
                <small>
                  {r.thrown}/{TUHO_ARROWS}
                </small>
              </li>
            ))}
          </ol>
          {left <= 0 && !state.finished && <p className="small">🎯 다 던졌어요! 친구들을 기다려요.</p>}
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function SangajiOnline({ roomId, players, uid, raw, now, onError }: OnlineProps) {
  const state: SangajiState = useMemo(() => normalizeSangaji(structuredClone(raw)), [raw]);
  const { send, busy } = useAction(roomId, onError);
  const mine = state.per[uid];
  const index = mine?.index ?? 0;
  const done = !mine || index >= state.puzzleIds.length;
  const puzzle = !done ? puzzleById(state.puzzleIds[index]) : undefined;
  const started = now >= state.startAt;
  const timeUp = now >= state.endAt;
  const [msg, setMsg] = useState<{ text: string; kind: 'info' | 'error' | 'good' } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);

  const onSolved = useCallback(
    async (sticks: string[]) => {
      play('solve');
      setMsg({ text: '정답! 다음 문제로 가요', kind: 'good' });
      const r = await send('submit', { index, sticks });
      if (!r) setMsg(null);
    },
    [send, index],
  );

  const rows = state.players
    .map((u) => ({ u, solved: state.per[u]?.solved ?? 0, marks: state.per[u]?.marks ?? '', index: state.per[u]?.index ?? 0 }))
    .sort((a, b) => b.solved - a.solved);

  return (
    <div className="sangaji-layout online">
      <Countdown startAt={state.startAt} now={now} />
      <div className="tuho-hud">
        <Timer endAt={state.endAt} now={Math.max(now, state.startAt)} total={(state.endAt - state.startAt) / 1000} />
        <div className="progress-dots">
          {state.puzzleIds.map((id, i) => (
            <span key={id} className={'pdot ' + (mine?.marks[i] === 'o' ? 'ok' : mine?.marks[i] === 'x' ? 'skip' : i === index ? 'now' : '')}>
              {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="sangaji-online-main">
        <div className="sangaji-online-board">
          {puzzle && started ? (
            <>
              <div className="question-card">
                <span className="q-kind">{index + 1}</span>
                <div>
                  <h2>
                    {puzzle.title} <small>({LEVEL_NAMES[puzzle.level]})</small>
                  </h2>
                  <p>{puzzle.question}</p>
                </div>
                <button className="btn small" disabled={busy || timeUp} onClick={() => send('skip', { index })}>
                  ⏭️ 건너뛰기
                </button>
              </div>
              <SangajiPlayer key={puzzle.id + index} puzzle={puzzle} onSolved={onSolved} disabled={busy || timeUp} onMessage={(text, kind) => setMsg({ text, kind: kind ?? 'info' })} />
            </>
          ) : done ? (
            <div className="wait-card">🎉 모든 문제를 끝냈어요! 친구들을 기다려요…</div>
          ) : (
            <div className="wait-card">곧 시작해요! 준비하세요…</div>
          )}
          {msg && <div className={`toast ${msg.kind}`}>{msg.text}</div>}
        </div>
        <aside className="scoreboard">
          <h3>친구들이 푼 문제</h3>
          <ol>
            {rows.map((r) => (
              <li key={r.u} className={r.u === uid ? 'me' : ''}>
                <Avatar id={avatarOf(players, r.u)} size={36} />
                <span className="sb-name">{nameOf(players, r.u)}</span>
                <b className="sb-score">{r.solved}문제</b>
                <small>{r.index >= state.puzzleIds.length ? '끝!' : `${r.index + 1}번 푸는 중`}</small>
              </li>
            ))}
          </ol>
          <p className="small">친구의 답은 보이지 않아요. 내 힘으로 풀어 봐요!</p>
        </aside>
      </div>
    </div>
  );
}
