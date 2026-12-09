/** 대기실 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { GAME_META, TEAM_NAMES, playerOrder, type Player, type Room } from '../../shared/rooms';
import { Avatar } from '../components/Avatar';
import { callApi } from '../lib/api';
import { play } from '../lib/sound';
import { serverNow } from '../lib/live';

export function isOnlineNow(p: Player | undefined) {
  if (!p) return false;
  if (!p.presence) return true;
  return p.presence.online || serverNow() - p.presence.lastSeen < 8000;
}

export function Lobby({
  roomId,
  room,
  players,
  uid,
  onError,
}: {
  roomId: string;
  room: Room;
  players: Record<string, Player>;
  uid: string;
  onError: (msg: string) => void;
}) {
  const order = playerOrder(players);
  const isHost = room.hostUid === uid;
  const meta = GAME_META[room.game];
  const link = `${location.origin}/join?code=${room.code}`;
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 260, color: { dark: '#3b2a20', light: '#fffaf0' } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [link]);

  const update = async (patch: Record<string, unknown>) => {
    setBusy(true);
    try {
      await callApi({ op: 'updateRoom', roomId, ...patch });
      play('click');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const start = async () => {
    setBusy(true);
    try {
      await callApi({ op: 'startGame', roomId });
      play('go');
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const team = room.game === 'yut' && room.settings.yutTeam;
  const enough = order.length >= meta.min && (!team || order.length === 4);
  const minMax = meta.max;

  return (
    <div className="lobby">
      <section className="lobby-code">
        <h2>참여 코드</h2>
        <div className="code-big" aria-label={`참여 코드 ${room.code.split('').join(' ')}`}>
          {room.code.split('').map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
        {qr && <img className="qr" src={qr} alt="참여 QR코드" />}
        <p className="small">친구가 QR코드를 찍거나, 홈 화면에서 코드를 입력하면 들어와요.</p>
        <button
          className="btn small"
          onClick={() => {
            navigator.clipboard
              ?.writeText(link)
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
              .catch(() => undefined);
          }}
        >
          {copied ? '✅ 복사했어요' : '🔗 참여 링크 복사'}
        </button>
      </section>

      <section className="lobby-players">
        <h2>
          모인 친구 <b>{order.length}</b> / {room.maxPlayers}명
        </h2>
        <ul className="player-grid">
          {order.map((u, i) => {
            const p = players[u];
            const online = isOnlineNow(p);
            return (
              <li key={u} className={'lobby-player' + (online ? '' : ' offline') + (u === uid ? ' me' : '')}>
                <Avatar id={p.avatar} size={72} />
                <span className="lp-name">
                  {u === room.hostUid && <span className="crown" title="방장">👑</span>}
                  {p.name}
                  {u === uid && <em> (나)</em>}
                </span>
                {team && <span className={`team-tag t${i % 2}`}>{TEAM_NAMES[i % 2]}</span>}
                {!online && <small className="offline-tag">연결 끊김</small>}
              </li>
            );
          })}
          {Array.from({ length: Math.max(0, room.maxPlayers - order.length) }, (_, i) => (
            <li key={'e' + i} className="lobby-player empty">
              <span className="empty-seat">?</span>
              <span className="lp-name">기다리는 중</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="lobby-settings">
        <h2>놀이 설정 {isHost ? '' : <small>(방장이 정해요)</small>}</h2>
        {meta.max > meta.min && !team && (
          <div className="setting-row">
            <span>최대 인원</span>
            <div className="seg">
              {Array.from({ length: minMax - meta.min + 1 }, (_, i) => meta.min + i).map((n) => (
                <button key={n} className={room.maxPlayers === n ? 'on' : ''} disabled={!isHost || busy || n < order.length} onClick={() => update({ maxPlayers: n })}>
                  {n}명
                </button>
              ))}
            </div>
          </div>
        )}
        {room.game === 'yut' && (
          <>
            <div className="setting-row">
              <span>대결 방식</span>
              <div className="seg">
                <button className={!team ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { yutTeam: false } })}>
                  개인전
                </button>
                <button className={team ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { yutTeam: true } })}>
                  2대2 팀전
                </button>
              </div>
            </div>
            <div className="setting-row">
              <span>말 개수</span>
              <div className="seg">
                <button className={room.settings.yutPieces !== 4 ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { yutPieces: 2 } })}>
                  빠른 놀이 (2개)
                </button>
                <button className={room.settings.yutPieces === 4 ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { yutPieces: 4 } })}>
                  일반 놀이 (4개)
                </button>
              </div>
            </div>
            {team && <p className="small">들어온 순서대로 청팀·홍팀이 번갈아 정해져요. 팀끼리 말을 함께 써요.</p>}
          </>
        )}
        {room.game === 'gonu' && (
          <div className="setting-row">
            <span>고누 종류</span>
            <div className="seg">
              <button className={room.settings.gonuVariant !== 'hobak' ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { gonuVariant: 'umul' } })}>
                💧 우물고누 (쉬움)
              </button>
              <button className={room.settings.gonuVariant === 'hobak' ? 'on' : ''} disabled={!isHost || busy} onClick={() => update({ settings: { gonuVariant: 'hobak' } })}>
                🎃 호박고누 (보통)
              </button>
            </div>
          </div>
        )}
        {room.game === 'tuho' && <p className="small">화살 10개 · 제한 시간 90초 · 모두 동시에 던져요.</p>}
        {room.game === 'sangaji' && <p className="small">같은 문제 3개 · 제한 시간 3분 · 힌트 없이 대결해요.</p>}
      </section>

      <div className="lobby-actions">
        {isHost ? (
          <button className="btn primary huge" disabled={!enough || busy} onClick={start}>
            {enough ? '▶ 놀이 시작!' : team ? '4명이 모이면 시작할 수 있어요' : `친구가 ${meta.min}명 이상 모이면 시작해요`}
          </button>
        ) : (
          <p className="waiting-host">⏳ 방장이 시작 버튼을 누르기를 기다려요…</p>
        )}
      </div>
    </div>
  );
}
