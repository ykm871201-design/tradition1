/**
 * 선생님 수업 방
 * - 선생님: QR·코드 보여 주기, 들어온 학생 보기, 모둠 랜덤 짓기, 한꺼번에 시작·멈추기, 모둠별 결과 보기
 * - 학생: 기다리다가 선생님이 시작하면 자동으로 내 모둠 놀이 화면으로 들어간다
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import { GAME_META, TEAM_NAMES, type GameId } from '../../shared/rooms';
import { groupSizeRange, type ClassGroup, type ClassInfo, type ClassMember } from '../../shared/classroom';
import { ensureUser } from '../lib/firebase';
import { useConnected, useDbValue, usePresence, useServerClock } from '../lib/live';
import { callApi } from '../lib/api';
import { save } from '../lib/storage';
import { play } from '../lib/sound';
import { Avatar } from '../components/Avatar';
import { ConnectionBanner, Modal, Toast, TopBar, useFlash } from '../components/ui';
import { RoomView } from './RoomPage';

const SOLO: Record<GameId, React.LazyExoticComponent<() => React.JSX.Element>> = {
  yut: lazy(() => import('../games/yut/YutSolo')),
  gonu: lazy(() => import('../games/gonu/GonuSolo')),
  tuho: lazy(() => import('../games/tuho/TuhoSolo')),
  sangaji: lazy(() => import('../games/sangaji/SangajiSolo')),
};

export default function ClassPage() {
  const { classId = '' } = useParams();
  const nav = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  useEffect(() => {
    ensureUser()
      .then(setUser)
      .catch(() => setAuthError('인터넷 연결을 확인하고 새로고침해 주세요.'));
  }, []);
  const uid = user?.uid ?? null;
  const clsQ = useDbValue<ClassInfo>(uid ? `classes/${classId}` : null);
  const cls = clsQ.value;

  if (authError) return <Center text={authError} />;
  if (!uid || !clsQ.loaded) return <Center text="수업 방에 들어가는 중…" spinner />;
  if (clsQ.error || !cls)
    return (
      <div className="page">
        <TopBar title="선생님 수업 방" />
        <div className="setup-card">
          <h2>{clsQ.error ? '수업 방에 들어갈 수 없어요' : '수업이 끝났어요'}</h2>
          <p>선생님이 보여 주는 QR코드를 찍거나 참여 코드를 넣어서 들어와 주세요.</p>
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
  if (cls.teacherUid === uid) return <TeacherDashboard classId={classId} cls={cls} />;
  return <StudentClass classId={classId} cls={cls} uid={uid} />;
}

/* ------------------------------------------------------------------ */
/* 학생 화면 */

function StudentClass({ classId, cls, uid }: { classId: string; cls: ClassInfo; uid: string }) {
  const nav = useNavigate();
  const meQ = useDbValue<ClassMember>(`classMembers/${classId}/${uid}`);
  const me = meQ.value && typeof meQ.value.name === 'string' ? meQ.value : null;
  const { connected, loaded } = useConnected(true);
  usePresence(`classMembers/${classId}`, uid, !!me);
  useEffect(() => {
    if (me) save({ lastRoom: { classId, game: cls.game, at: Date.now() } });
  }, [!!me, classId, cls.game]); // eslint-disable-line react-hooks/exhaustive-deps

  const a = me?.assign;
  const active = cls.status === 'playing' && a && a.round === cls.round;
  const name = GAME_META[cls.game].name;
  // 놀이가 시작되면 소리로 알려 준다
  useEffect(() => {
    if (active) play('go');
  }, [active, a?.roomId, a?.round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!meQ.loaded) return <Center text="수업 방에 들어가는 중…" spinner />;
  if (!me)
    return (
      <div className="page">
        <TopBar title="선생님 수업 방" />
        <div className="setup-card">
          <h2>수업 방에 없어요</h2>
          <p>선생님 QR코드나 참여 코드로 다시 들어와 주세요.</p>
          <button className="btn primary" onClick={() => nav(`/join?code=${cls.code}`)}>
            다시 들어가기
          </button>
        </div>
      </div>
    );

  if (active && a?.roomId) return <RoomView key={a.roomId} roomId={a.roomId} classMode />;
  if (active && a?.solo) {
    const Solo = SOLO[cls.game];
    return (
      <>
        <p className="solo-banner">🤖 이번 판은 짝이 없어서 컴퓨터와 연습해요. 다음 판에는 친구와 함께해요!</p>
        <Suspense fallback={<Center text="놀이를 준비하는 중…" spinner />}>
          {/* 두 판 연속 혼자 연습이어도 판마다 새 놀이로 시작한다 */}
          <Solo key={a.round} />
        </Suspense>
      </>
    );
  }

  const myGroup = (cls.groups ?? []).find((g) => g.members?.some((m) => m.uid === uid));
  let msg = '선생님이 모둠을 짓고 있어요. 조금만 기다려 주세요!';
  if (cls.status === 'grouped' && myGroup) msg = '모둠이 정해졌어요! 선생님이 시작하면 바로 놀이가 시작돼요.';
  if (cls.status === 'grouped' && !myGroup) msg = '선생님이 모둠을 다시 지으면 함께할 수 있어요.';
  if (cls.status === 'playing') msg = '친구들이 놀이 중이에요. 다음 판에 함께할 수 있게 기다려 주세요.';

  return (
    <div className="page">
      <TopBar title={`${name} · 선생님 수업 방`} game={cls.game} />
      <ConnectionBanner connected={connected} loaded={loaded} />
      <div className="setup-card student-wait">
        <Avatar id={me.avatar} size={120} />
        <h2>{me.name} 님, 환영해요!</h2>
        <p className="wait-msg">⏳ {msg}</p>
        {cls.status === 'grouped' && myGroup && (
          <div className="my-group">
            <b>우리 모둠</b>
            <ul>
              {myGroup.members.map((m, i) => (
                <li key={m.uid} className={m.uid === uid ? 'me' : ''}>
                  <Avatar id={m.avatar} size={56} />
                  <span>
                    {m.name}
                    {m.uid === uid && ' (나)'}
                  </span>
                  {myGroup.team && <span className={`team-tag t${i % 2}`}>{TEAM_NAMES[i % 2]}</span>}
                </li>
              ))}
            </ul>
            {myGroup.solo && <p className="small">짝이 없으면 컴퓨터와 연습해요.</p>}
          </div>
        )}
        <p className="small">기다리는 동안 위의 📜 놀이 방법을 읽어 보세요.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 선생님 화면 */

function isHere(m: ClassMember, now: number) {
  if (!m.presence) return true;
  return m.presence.online || now - m.presence.lastSeen < 8000;
}

function TeacherDashboard({ classId, cls }: { classId: string; cls: ClassInfo }) {
  const nav = useNavigate();
  const membersQ = useDbValue<Record<string, ClassMember>>(`classMembers/${classId}`);
  const now = useServerClock(true, 1000);
  const { connected, loaded } = useConnected(true);
  const { flash, show } = useFlash(3000);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: 'end' } | { kind: 'kick'; uid: string; name: string }>(null);
  const meta = GAME_META[cls.game];
  const link = `${location.origin}/join?code=${cls.code}`;

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 480, color: { dark: '#3b2a20', light: '#fffaf0' } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [link]);
  useEffect(() => {
    save({ lastRoom: { classId, teacher: true, game: cls.game, at: Date.now() } });
  }, [classId, cls.game]);

  const members = Object.fromEntries(Object.entries(membersQ.value ?? {}).filter(([, m]) => m && typeof m.name === 'string'));
  const order = Object.keys(members).sort((x, y) => members[x].joinedAt - members[y].joinedAt);
  const hereCount = order.filter((u) => isHere(members[u], now)).length;
  const groups = cls.groups ?? [];
  const inGroup = new Set(groups.flatMap((g) => (g.members ?? []).map((m) => m.uid)));
  const playing = cls.status === 'playing';
  const team = cls.game === 'yut' && !!cls.settings.yutTeam;
  const rooms = groups.filter((g) => g.roomId);
  const finishedCount = rooms.filter((g) => g.status === 'finished').length;

  const run = async (op: string, extra: Record<string, unknown> = {}, sound = 'click', okMsg?: string) => {
    setBusy(true);
    try {
      await callApi({ op, classId, ...extra });
      play(sound as any);
      if (okMsg) show(okMsg, 'good');
    } catch (e: any) {
      play('wrong');
      show(e.message ?? '문제가 생겼어요.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const [minSize, maxSize] = groupSizeRange(cls.game);
  const sizeChoices = Array.from({ length: maxSize - minSize + 1 }, (_, i) => minSize + i);

  return (
    <div className="page">
      <TopBar title={`${meta.name} · 선생님 화면`} game={cls.game} />
      <ConnectionBanner connected={connected} loaded={loaded} />
      <div className={'class-dash' + (playing ? ' is-playing' : '')}>
        <section className="lobby-code">
          <h2>학생 참여 코드</h2>
          <div className="code-big" aria-label={`참여 코드 ${cls.code.split('').join(' ')}`}>
            {cls.code.split('').map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
          {qr && <img className="qr" src={qr} alt="참여 QR코드" />}
          <p className="small">학생들이 태블릿 카메라로 QR코드를 찍거나, 홈 화면의 ‘참여 코드’에 숫자 4자리를 넣으면 들어와요.</p>
          <button className="btn small" onClick={() => setBig(true)}>
            📺 크게 보여 주기
          </button>
        </section>

        <section className="class-students">
          <h2>
            들어온 학생 <b>{hereCount}</b>명{order.length !== hereCount && <span className="small"> (전체 {order.length}명)</span>}
          </h2>
          {order.length === 0 && <p className="empty-note">아직 들어온 학생이 없어요. QR코드를 보여 주세요.</p>}
          <ul className="student-chips">
            {order.map((u) => {
              const m = members[u];
              const here = isHere(m, now);
              const isNew = cls.status !== 'gathering' && !inGroup.has(u);
              return (
                <li key={u} className={'student-chip' + (here ? '' : ' offline')}>
                  <Avatar id={m.avatar} size={40} />
                  <span className="sc-name">{m.name}</span>
                  {!here && <span className="offline-tag">끊김</span>}
                  {isNew && <span className="new-tag">새로 옴</span>}
                  <button className="kick" aria-label={`${m.name} 내보내기`} title="내보내기" onClick={() => setConfirm({ kind: 'kick', uid: u, name: m.name })}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="lobby-settings">
          <h2>놀이 설정</h2>
          {playing && <p className="small">놀이를 멈추면 설정을 바꿀 수 있어요.</p>}
          <div className="setting-row">
            <span>모둠 인원</span>
            {cls.game === 'gonu' ? (
              <b>2명씩 (고정)</b>
            ) : team ? (
              <b>4명씩 팀전</b>
            ) : (
              <div className="seg">
                {sizeChoices.map((n) => (
                  <button key={n} className={cls.groupSize === n ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { groupSize: n })}>
                    {n}명씩
                  </button>
                ))}
              </div>
            )}
          </div>
          {cls.game === 'yut' && (
            <>
              <div className="setting-row">
                <span>대결 방식</span>
                <div className="seg">
                  <button className={!team ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { yutTeam: false } })}>
                    개인전
                  </button>
                  <button className={team ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { yutTeam: true } })}>
                    2대2 팀전
                  </button>
                </div>
              </div>
              <div className="setting-row">
                <span>말 개수</span>
                <div className="seg">
                  <button className={cls.settings.yutPieces !== 4 ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { yutPieces: 2 } })}>
                    빠른 놀이 (2개)
                  </button>
                  <button className={cls.settings.yutPieces === 4 ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { yutPieces: 4 } })}>
                    일반 놀이 (4개)
                  </button>
                </div>
              </div>
            </>
          )}
          {cls.game === 'gonu' && (
            <div className="setting-row">
              <span>고누 종류</span>
              <div className="seg">
                <button className={cls.settings.gonuVariant !== 'hobak' ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { gonuVariant: 'umul' } })}>
                  우물고누 (쉬움)
                </button>
                <button className={cls.settings.gonuVariant === 'hobak' ? 'on' : ''} disabled={busy || playing} onClick={() => run('updateClass', { settings: { gonuVariant: 'hobak' } })}>
                  호박고누 (보통)
                </button>
              </div>
            </div>
          )}
          {cls.game === 'gonu' && <p className="small">학생 수가 홀수이면 한 명은 컴퓨터와 연습해요.</p>}
          {cls.game === 'tuho' && <p className="small">화살 10개 · 제한 시간 90초 · 모둠 친구들이 동시에 던져요.</p>}
          {cls.game === 'sangaji' && <p className="small">모둠마다 같은 문제 3개 · 제한 시간 3분 · 힌트 없이 대결해요.</p>}
        </section>

        <section className="class-control">
          {cls.status === 'gathering' && (
            <>
              <button className="btn primary huge" disabled={busy || hereCount < 2} onClick={() => run('shuffleClass', {}, 'go')}>
                🎲 랜덤으로 모둠 짓기
              </button>
              <p className="small center">{hereCount < 2 ? '학생이 2명 이상 들어오면 모둠을 지을 수 있어요.' : `접속한 학생 ${hereCount}명을 섞어서 모둠을 만들어요.`}</p>
            </>
          )}
          {cls.status === 'grouped' && (
            <div className="control-row">
              <button className="btn primary huge" disabled={busy} onClick={() => run('startClass', {}, 'go', '모든 모둠이 시작했어요!')}>
                ▶ 모두 시작!
              </button>
              <button className="btn big" disabled={busy || hereCount < 2} onClick={() => run('shuffleClass', {}, 'go')}>
                🎲 다시 섞기
              </button>
            </div>
          )}
          {playing && (
            <>
              <p className="round-status">
                <b>{cls.round}번째 판</b> 진행 중 · 끝난 모둠 <b>{finishedCount}</b> / {rooms.length}
              </p>
              <div className="control-row">
                <button className="btn primary big" disabled={busy} onClick={() => run('startClass', {}, 'go', '같은 모둠으로 새 판을 시작했어요!')}>
                  🔁 같은 모둠으로 새 판
                </button>
                <button className="btn big" disabled={busy || hereCount < 2} onClick={() => run('shuffleClass', {}, 'go', '새 모둠을 지었어요. ‘모두 시작’을 눌러 주세요.')}>
                  🎲 새로 섞기
                </button>
                <button className="btn big danger" disabled={busy} onClick={() => run('stopClass', {}, 'click', '모두 멈췄어요. 학생들은 기다리는 화면으로 돌아가요.')}>
                  ⏹ 모두 멈추기
                </button>
              </div>
            </>
          )}
        </section>

        {groups.length > 0 && (
          <section className="class-groups">
            <h2>모둠 {groups.length}개</h2>
            <div className="group-grid">
              {groups.map((g, i) => (
                <GroupCard key={i} index={i} group={g} members={members} now={now} playing={playing} />
              ))}
            </div>
          </section>
        )}

        <div className="class-end">
          <button className="btn small danger" disabled={busy} onClick={() => setConfirm({ kind: 'end' })}>
            🚪 수업 끝내기
          </button>
        </div>
      </div>

      {big && (
        <div className="big-code" onClick={() => setBig(false)}>
          <div className="big-code-inner">
            <h2>{meta.name} 수업 방에 들어와요!</h2>
            <div className="code-big huge-code">
              {cls.code.split('').map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
            {qr && <img src={qr} alt="참여 QR코드" />}
            <p>태블릿 카메라로 QR코드를 찍거나, 홈 화면에서 참여 코드를 넣어요.</p>
            <p className="small">화면을 누르면 닫혀요</p>
          </div>
        </div>
      )}
      {confirm?.kind === 'kick' && (
        <Modal onClose={() => setConfirm(null)}>
          <div className="confirm">
            <h2>{confirm.name} 학생을 내보낼까요?</h2>
            <p>잘못 들어왔거나 이름이 겹칠 때 써요. 다시 코드로 들어올 수 있어요.</p>
            <div className="row-btns">
              <button className="btn" onClick={() => setConfirm(null)}>
                아니요
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  const u = confirm.uid;
                  setConfirm(null);
                  run('kickMember', { uid: u });
                }}
              >
                내보내기
              </button>
            </div>
          </div>
        </Modal>
      )}
      {confirm?.kind === 'end' && (
        <Modal onClose={() => setConfirm(null)}>
          <div className="confirm">
            <h2>수업을 끝낼까요?</h2>
            <p>모든 모둠의 놀이가 닫히고, 이 참여 코드는 더 이상 쓸 수 없어요.</p>
            <div className="row-btns">
              <button className="btn" onClick={() => setConfirm(null)}>
                아니요
              </button>
              <button
                className="btn danger"
                onClick={async () => {
                  setConfirm(null);
                  await run('endClass');
                  save({ lastRoom: null });
                  nav('/teacher');
                }}
              >
                수업 끝내기
              </button>
            </div>
          </div>
        </Modal>
      )}
      <Toast text={flash?.text ?? null} kind={flash?.kind} />
    </div>
  );
}

const MEDALS = ['🥇', '🥈', '🥉'];

function GroupCard({
  index,
  group,
  members,
  now,
  playing,
}: {
  index: number;
  group: ClassGroup;
  members: Record<string, ClassMember>;
  now: number;
  playing: boolean;
}) {
  const status = !playing ? 'ready' : group.solo ? 'solo' : (group.status ?? 'ready');
  const badge = { ready: '준비', playing: '놀이 중', finished: '끝', solo: '컴퓨터와 연습' }[status];
  const rows = Object.values(group.rows ?? {});
  return (
    <div className={`group-card gs-${status}`}>
      <div className="group-head">
        <b>{index + 1}모둠</b>
        {group.team && <span className="small">팀전</span>}
        <span className="group-badge">{badge}</span>
      </div>
      {status === 'finished' && rows.length > 0 ? (
        <>
          <p className="group-title">🎉 {group.title}</p>
          <ol className="group-rows">
            {rows.map((r) => (
              <li key={r.uid}>
                <span>{MEDALS[r.rank - 1] ?? `${r.rank}등`}</span>
                <Avatar id={r.avatar} size={30} />
                <span className="gr-name">{r.name}</span>
                <span className="gr-score">{r.score}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <ul className="group-members">
          {(group.members ?? []).map((m, i) => {
            const cur = members[m.uid];
            const here = cur ? isHere(cur, now) : false;
            return (
              <li key={m.uid} className={here ? '' : 'offline'}>
                <Avatar id={m.avatar} size={32} />
                <span>{m.name}</span>
                {group.team && <span className={`team-tag t${i % 2}`}>{TEAM_NAMES[i % 2]}</span>}
                {!cur && <span className="offline-tag">나감</span>}
                {cur && !here && <span className="offline-tag">끊김</span>}
              </li>
            );
          })}
        </ul>
      )}
      {status === 'ready' && group.solo && <p className="small">짝이 없어서 컴퓨터와 연습해요.</p>}
    </div>
  );
}

function Center({ text, spinner }: { text: string; spinner?: boolean }) {
  return (
    <div className="center-msg">
      {spinner && <span className="spinner" />}
      <p>{text}</p>
    </div>
  );
}
