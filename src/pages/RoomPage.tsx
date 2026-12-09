/** 대전방: 대기실 → 놀이 → 결과. 새로고침해도 같은 방으로 돌아온다.
 *  선생님 수업 방(classMode)에서는 선생님 화면이 시작·다음 판을 정하므로 다시 하기 버튼이 없다. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import { GAME_META, HOST_TIMEOUT_MS, TURN_TIMEOUT_MS, type Player, type Results, type Room } from '../../shared/rooms';
import { ensureUser } from '../lib/firebase';
import { useConnected, useDbValue, usePresence, useServerClock } from '../lib/live';
import { callApi } from '../lib/api';
import { getSaved, save } from '../lib/storage';
import { ConnectionBanner, Modal, Toast, TopBar, useFlash } from '../components/ui';
import { ResultScreen } from '../components/ResultScreen';
import { Lobby } from './Lobby';
import { GonuOnline, SangajiOnline, TuhoOnline, YutOnline, type OnlineProps } from '../games/online';

export default function RoomPage() {
  const { roomId = '' } = useParams();
  return <RoomView roomId={roomId} />;
}

export function RoomView({ roomId, classMode = false }: { roomId: string; classMode?: boolean }) {
  const nav = useNavigate();
  const [resultHidden, setResultHidden] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const { flash, show } = useFlash(3000);
  const [confirm, setConfirm] = useState<'leave' | 'restart' | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    ensureUser()
      .then(setUser)
      .catch(() => setAuthError('인터넷 연결을 확인하고 새로고침해 주세요.'));
  }, []);

  const uid = user?.uid ?? null;
  const roomQ = useDbValue<Room>(uid ? `rooms/${roomId}` : null);
  const playersQ = useDbValue<Record<string, Player>>(uid ? `players/${roomId}` : null);
  const room = roomQ.value;
  const players = Object.fromEntries(Object.entries(playersQ.value ?? {}).filter(([, p]) => p && typeof p.name === 'string'));
  const isMember = !!(uid && players[uid]);
  const status = room?.status;
  const stateQ = useDbValue<any>(isMember && status && status !== 'waiting' ? `gameStates/${roomId}` : null);
  const resultsQ = useDbValue<Results>(isMember && status === 'finished' ? `results/${roomId}` : null);
  const { connected, loaded: connLoaded } = useConnected(!!uid);
  // 초를 세는 투호·산가지 놀이 중에만 자주 다시 그린다 (대기실·윷·고누는 1초면 충분)
  const timed = status === 'playing' && (room?.game === 'tuho' || room?.game === 'sangaji');
  const now = useServerClock(!!uid, timed ? 250 : 1000);

  usePresence(`players/${roomId}`, uid, isMember);

  // 새로고침 뒤 돌아올 수 있게 기억
  useEffect(() => {
    if (room && isMember && !classMode) save({ lastRoom: { roomId, game: room.game, at: Date.now() } });
  }, [room?.game, isMember, roomId, classMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const gone = uid && (roomQ.error || (roomQ.loaded && !room) || (playersQ.loaded && !playersQ.error && room && !isMember));
  useEffect(() => {
    if (gone && getSaved().lastRoom?.roomId === roomId) save({ lastRoom: null });
  }, [gone, roomId]);

  /* ---------- 시간·연결 확인 (서버가 직접 다시 확인한다) ---------- */
  const lastTick = useRef(0);
  const raw = stateQ.value;
  useEffect(() => {
    if (!room || !isMember || !uid || !connected) return;
    const t = now;
    if (t - lastTick.current < 5000) return;
    let need = false;
    const host = players[room.hostUid];
    if (!host || (host.presence && !host.presence.online && t - host.presence.lastSeen > HOST_TIMEOUT_MS)) need = true;
    if (room.status === 'playing' && raw && !raw.finished && raw.gameNo === room.gameNo) {
      if ((raw.kind === 'tuho' || raw.kind === 'sangaji') && t > raw.endAt + 500) need = true;
      if (raw.kind === 'yut' || raw.kind === 'gonu') {
        const players0 = Object.values(raw.players ?? {}) as string[];
        const turnUid = players0[raw.turn];
        const p = players[turnUid];
        // 접속 기록이 없으면 들어온 뒤로 접속하지 않은 것으로 본다 (서버와 같은 기준)
        const seen = p ? (p.presence ?? { online: false, lastSeen: p.joinedAt }) : null;
        if (turnUid !== uid && (!seen || (!seen.online && t - seen.lastSeen > TURN_TIMEOUT_MS))) need = true;
      }
    }
    if (need) {
      lastTick.current = t;
      callApi({ op: 'tick', roomId }).catch(() => undefined);
    }
  });

  const onError = useCallback((m: string) => show(m, 'error'), [show]);

  const leave = async () => {
    setLeaving(true);
    try {
      await callApi({ op: 'leaveRoom', roomId });
    } catch {
      /* 이미 나간 경우 */
    }
    save({ lastRoom: null });
    nav('/');
  };
  const restart = async () => {
    setConfirm(null);
    try {
      await callApi({ op: 'startGame', roomId, restart: true });
    } catch (e: any) {
      onError(e.message);
    }
  };
  const backToLobby = async () => {
    try {
      await callApi({ op: 'rematch', roomId });
    } catch (e: any) {
      onError(e.message);
    }
  };

  /* ---------- 화면 ---------- */
  if (authError) return <Center text={authError} />;
  if (!uid || !roomQ.loaded || !playersQ.loaded) return <Center text="방에 들어가는 중…" spinner />;
  if (gone && classMode)
    return (
      <div className="setup-card">
        <h2>이 놀이는 끝났어요</h2>
        <p>선생님이 다음 판을 시작하면 자동으로 들어가요.</p>
      </div>
    );
  if (gone)
    return (
      <div className="page">
        <TopBar title="대전방" />
        <div className="setup-card">
          <h2>방에 들어갈 수 없어요</h2>
          <p>방이 없어졌거나, 이 방의 참가자가 아니에요. 참여 코드로 다시 들어가 주세요.</p>
          <div className="row-btns">
            <button className="btn primary" onClick={() => nav('/join')}>
              참여 코드 입력하기
            </button>
            <button className="btn" onClick={() => nav('/')}>
              홈으로
            </button>
          </div>
        </div>
      </div>
    );
  if (!room) return <Center text="방 정보를 불러오는 중…" spinner />;

  const isHost = room.hostUid === uid;
  const name = GAME_META[room.game].name;
  const stateReady = raw && raw.gameNo === room.gameNo;
  const props: OnlineProps | null = stateReady ? { roomId, room, players, uid, raw, now, onError } : null;
  const results = resultsQ.value && resultsQ.value.gameNo === room.gameNo ? resultsQ.value : null;

  return (
    <div className="page">
      <TopBar
        title={status === 'waiting' ? `${name} · 대기실` : name}
        game={room.game}
        onHome={() => setConfirm('leave')}
        onRestart={status === 'waiting' || classMode ? undefined : () => setConfirm('restart')}
        restartDisabled={!isHost}
        restartLabel="처음부터"
      />
      <ConnectionBanner connected={connected} loaded={connLoaded} />
      {status === 'waiting' && <Lobby roomId={roomId} room={room} players={players} uid={uid} onError={onError} />}
      {status !== 'waiting' && !props && <Center text="놀이를 준비하는 중…" spinner />}
      {status !== 'waiting' && props && (
        <>
          {/* 새 판(gameNo)마다 새로 그려 지난 판의 화면 상태(보낸 화살 수 등)가 남지 않게 한다 */}
          {room.game === 'yut' && <YutOnline key={room.gameNo} {...props} />}
          {room.game === 'gonu' && <GonuOnline key={room.gameNo} {...props} />}
          {room.game === 'tuho' && <TuhoOnline key={room.gameNo} {...props} />}
          {room.game === 'sangaji' && <SangajiOnline key={room.gameNo} {...props} />}
        </>
      )}
      {status === 'finished' && results && classMode && !resultHidden && (
        <DelayedResult delay={room.game === 'yut' ? 1800 : 900}>
          <ResultScreen
            title={results.title}
            rows={Object.values(results.rows ?? {})}
            myUid={uid}
            waitingNote="🧑‍🏫 선생님이 다음 판을 시작하면 자동으로 넘어가요. 잠깐 기다려 주세요!"
            onClose={() => setResultHidden(true)}
          />
        </DelayedResult>
      )}
      {status === 'finished' && results && !classMode && (
        <DelayedResult delay={room.game === 'yut' ? 1800 : 900}>
          <ResultScreen
            title={results.title}
            rows={Object.values(results.rows ?? {})}
            myUid={uid}
            onRematch={restart}
            rematchDisabled={!isHost}
            rematchNote={isHost ? '누르면 모두 같이 새 놀이를 시작해요.' : '방장이 누르면 모두 같이 다시 시작해요.'}
            extraButton={isHost ? { label: '👥 대기실로 (설정 바꾸기)', onClick: backToLobby } : undefined}
            onExit={leave}
          />
        </DelayedResult>
      )}
      <Toast text={flash?.text ?? null} kind={flash?.kind} />
      {confirm === 'leave' && classMode && (
        <Modal onClose={() => setConfirm(null)}>
          <div className="confirm">
            <h2>홈으로 갈까요?</h2>
            <p>선생님 QR이나 코드로 다시 들어오면 하던 놀이로 돌아와요.</p>
            <div className="row-btns">
              <button className="btn" onClick={() => setConfirm(null)}>
                계속 놀기
              </button>
              <button className="btn danger" onClick={() => nav('/')}>
                홈으로
              </button>
            </div>
          </div>
        </Modal>
      )}
      {confirm === 'leave' && !classMode && (
        <Modal onClose={() => setConfirm(null)}>
          <div className="confirm">
            <h2>방에서 나갈까요?</h2>
            <p>{status === 'playing' ? '놀이 중에 나가면 이번 놀이에서 빠지게 돼요.' : '나가도 참여 코드로 다시 들어올 수 있어요.'}</p>
            <div className="row-btns">
              <button className="btn" onClick={() => setConfirm(null)}>
                계속 놀기
              </button>
              <button className="btn danger" onClick={leave} disabled={leaving}>
                나가기
              </button>
            </div>
          </div>
        </Modal>
      )}
      {confirm === 'restart' && (
        <Modal onClose={() => setConfirm(null)}>
          <div className="confirm">
            <h2>모두 처음부터 다시 할까요?</h2>
            <p>지금 놀이는 끝나고, 같은 친구들과 새 놀이를 시작해요.</p>
            <div className="row-btns">
              <button className="btn" onClick={() => setConfirm(null)}>
                아니요
              </button>
              <button className="btn primary" onClick={restart}>
                처음부터!
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function DelayedResult({ delay, children }: { delay: number; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return show ? <>{children}</> : null;
}

function Center({ text, spinner }: { text: string; spinner?: boolean }) {
  return (
    <div className="center-msg">
      {spinner && <span className="spinner" />}
      <p>{text}</p>
    </div>
  );
}
