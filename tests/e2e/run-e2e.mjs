// 여러 브라우저로 실제 온라인 대결을 끝까지 진행해 보는 E2E 테스트.
// 먼저 에뮬레이터, 개발용 API, Vite(VITE_USE_EMULATOR=true)를 켜 두어야 해요.
//   npm run emulators
//   FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_PROJECT_ID=demo-tradition npm run dev:api
//   VITE_USE_EMULATOR=true npm run dev
//   npm run test:e2e
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

// 전역 설치된 playwright도 찾을 수 있게 require 사용
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.E2E_BASE ?? 'http://localhost:5173';
const SHOTS = process.env.E2E_SHOTS ?? 'test-results/e2e';
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function ok(name, cond, extra = '') {
  results.push({ name, pass: !!cond });
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
}

const browser = await chromium.launch();
const errors = [];
async function newPlayer(label, viewport = { width: 1180, height: 820 }) {
  const ctx = await browser.newContext({ viewport, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(`[${label}] ${m.text()}`);
  });
  return { ctx, page, label };
}

const GAMES = ['yut', 'gonu', 'tuho', 'sangaji'];
// 선생님: 놀이를 골라 수업 방 만들기 → 참여 코드
async function createClass(t, game) {
  await t.page.goto(`${BASE}/teacher`);
  await t.page.locator('.teacher-games .game-card').nth(GAMES.indexOf(game)).click();
  await t.page.waitForURL(/\/class\//, { timeout: 15000 });
  await t.page.locator('.code-big').first().waitFor();
  return (await t.page.locator('.code-big').first().innerText()).replace(/\D/g, '');
}
// 학생: QR코드 링크(/join?code=)로 들어가기
async function joinClass(p, code, name, avatar = 1) {
  await p.page.goto(`${BASE}/join?code=${code}`);
  await p.page.locator('.text-input').fill(name);
  await p.page.locator('.avatar-choice').nth(avatar).click();
  await p.page.getByRole('button', { name: '들어가기!' }).click();
  await p.page.waitForURL(/\/class\//, { timeout: 15000 });
  await p.page.locator('.student-wait').waitFor({ timeout: 10000 });
}
async function teacherClick(t, name) {
  const btn = t.page.getByRole('button', { name });
  await btn.first().waitFor({ timeout: 10000 });
  await btn.first().click();
  await sleep(800);
}
const studentsIn = (t) => t.page.locator('.student-chip:not(.offline)').count();
async function waitFor(cond, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await cond()) return true;
    await sleep(300);
  }
  return false;
}
const finished = (p) => p.page.locator('.result-card').isVisible();

// ---------- 윷놀이 ----------
async function yutStep(p) {
  const page = p.page;
  const throwBtn = page.locator('.throw-btn');
  if (await throwBtn.isEnabled().catch(() => false)) {
    await throwBtn.click();
    await sleep(900);
    return true;
  }
  const tokens = page.locator('.yut-token.clickable');
  if ((await tokens.count()) > 0) {
    const chips = page.locator('.chip:not([disabled])');
    if ((await chips.count()) > 1) await chips.first().click();
    await tokens.first().dispatchEvent('click');
    await sleep(150);
    const dest = page.locator('.dest-marker');
    if ((await dest.count()) > 0) {
      // 실제로 눌러 본다 (다른 말에 가려 눌리지 않으면 여기서 실패한다)
      await dest.first().click({ timeout: 3000 });
      await sleep(700);
      return true;
    }
  }
  return false;
}
async function playYut(players, label) {
  const t0 = Date.now();
  let steps = 0;
  while (Date.now() - t0 < 240000) {
    if ((await Promise.all(players.map(finished))).every(Boolean)) break;
    let acted = false;
    for (const p of players) if (await yutStep(p)) { acted = true; steps++; }
    if (!acted) await sleep(250);
  }
  const done = (await Promise.all(players.map(finished))).every(Boolean);
  ok(`${label}: 모든 친구 화면에 결과가 나와요`, done, `${steps}번 행동, ${Math.round((Date.now() - t0) / 1000)}초`);
  return done;
}

// ---------- 고누 ----------
async function gonuStep(p) {
  const stones = p.page.locator('.gonu-stone.clickable');
  const n = await stones.count();
  if (!n) return false;
  await stones.nth(Math.floor(Math.random() * n)).dispatchEvent('click');
  await sleep(120);
  const targets = p.page.locator('.gonu-target');
  const m = await targets.count();
  if (!m) return false;
  await targets.nth(Math.floor(Math.random() * m)).dispatchEvent('click');
  await sleep(500);
  return true;
}
async function playGonu(players, label) {
  const t0 = Date.now();
  let moves = 0;
  while (Date.now() - t0 < 180000) {
    if ((await Promise.all(players.map(finished))).every(Boolean)) break;
    let acted = false;
    for (const p of players) if (await gonuStep(p)) { acted = true; moves++; }
    if (!acted) await sleep(250);
  }
  const done = (await Promise.all(players.map(finished))).every(Boolean);
  ok(`${label}: 끝까지 두면 결과가 나와요`, done, `${moves}수`);
}

// ---------- 투호 ----------
async function tuhoThrow(page, power) {
  const box = await page.locator('.tuho-svg').boundingBox();
  const sx = box.x + box.width * 0.3;
  const sy = box.y + box.height * 0.55;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - box.width * 0.12 * power, sy + box.height * 0.12 * power, { steps: 6 });
  await page.mouse.up();
}
async function playTuho(players) {
  await sleep(4200); // 3·2·1 카운트다운
  const t0 = Date.now();
  while (Date.now() - t0 < 100000) {
    if ((await Promise.all(players.map(finished))).every(Boolean)) break;
    await Promise.all(
      players.map(async (p, i) => {
        if (await finished(p)) return;
        if (await p.page.locator('.tuho-field.ready').count()) {
          await tuhoThrow(p.page, 0.6 + 0.3 * Math.random() + i * 0.05);
        }
      }),
    );
    await sleep(600);
  }
  const done = (await Promise.all(players.map(finished))).every(Boolean);
  ok('투호: 화살 10개를 모두 던지면 결과가 나와요', done, `${Math.round((Date.now() - t0) / 1000)}초`);
  const scores = await players[0].page.locator('.result-score').allInnerTexts();
  ok('투호: 결과 화면에 점수가 있어요', scores.length === players.length, scores.join(', '));
}

// ---------- 산가지 ----------
async function playSangaji(players) {
  await sleep(4200);
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    if ((await Promise.all(players.map(finished))).every(Boolean)) break;
    for (const p of players) {
      const skip = p.page.getByRole('button', { name: /건너뛰기/ });
      if (await skip.isEnabled().catch(() => false)) {
        await skip.click();
        await sleep(400);
      }
    }
    await sleep(300);
  }
  ok('산가지: 3문제를 모두 넘기면 결과가 나와요', (await Promise.all(players.map(finished))).every(Boolean));
}

async function shot(p, name) {
  await p.page.screenshot({ path: `${SHOTS}/${name}.png` });
}

try {
  // 1) 홈·혼자 하기 화면이 열리는지
  const solo = await newPlayer('solo', { width: 820, height: 1180 });
  await solo.page.goto(BASE);
  ok('홈 화면에 놀이 카드 4개', (await solo.page.locator('.game-card').count()) === 4);
  await shot(solo, 'home-portrait');
  for (const g of ['yut', 'gonu', 'tuho', 'sangaji']) {
    await solo.page.goto(`${BASE}/play/${g}/solo`);
    await solo.page.locator('.topbar').waitFor();
    await sleep(400);
    await shot(solo, `solo-${g}`);
    ok(`${g} 혼자 하기 화면이 열려요`, await solo.page.locator('.topbar-title').isVisible());
  }

  // 1-1) 혼자 하기: 컴퓨터와 윷놀이 끝까지
  await solo.page.goto(`${BASE}/play/yut/solo`);
  await solo.page.locator('.choice').first().click();
  await solo.page.locator('.yut-board').waitFor();
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 180000 && !(await finished(solo))) {
      if (!(await yutStep(solo))) await sleep(300);
    }
    ok('혼자 윷놀이: 컴퓨터와 끝까지 할 수 있어요', await finished(solo), `${Math.round((Date.now() - t0) / 1000)}초`);
  }
  // 고누: 컴퓨터와
  await solo.page.goto(`${BASE}/play/gonu/solo`);
  await solo.page.locator('.choice').nth(1).click();
  await solo.page.locator('.gonu-board').waitFor();
  {
    const t0 = Date.now();
    let moves = 0;
    while (Date.now() - t0 < 120000 && !(await finished(solo))) {
      if (await gonuStep(solo)) moves++;
      else await sleep(300);
    }
    ok('혼자 호박고누: 컴퓨터가 두고, 끝나면 결과가 나와요', await finished(solo), `${moves}수`);
  }
  // 투호: 한 번 던지면 남은 화살이 줄어요
  await solo.page.goto(`${BASE}/play/tuho/solo`);
  await solo.page.locator('.tuho-field.ready').waitFor({ timeout: 8000 }).catch(() => {});
  await tuhoThrow(solo.page, 0.8);
  await sleep(2500);
  ok('혼자 투호: 끌었다 놓으면 화살이 날아가요', (await solo.page.locator('.arrow-icons i.used').count()) === 1);
  // 산가지: 막대를 끌어서 문제 풀기 (쉬움 3번)
  await solo.page.goto(`${BASE}/play/sangaji/solo`);
  await solo.page.locator('.puzzle-tile').nth(2).click();
  await solo.page.locator('.sangaji-svg').waitFor();
  {
    const from = await solo.page.locator('[data-id="h:2,0"] .stick-body').boundingBox();
    const to = await solo.page.locator('[data-slot="v:2,1"]').boundingBox();
    await solo.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await solo.page.mouse.down();
    await solo.page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
    await solo.page.mouse.up();
    await solo.page.locator('.solved-pop').waitFor({ timeout: 5000 }).catch(() => {});
    await shot(solo, 'solo-sangaji-solved');
    ok('혼자 산가지: 막대를 끌어 옮겨서 문제를 풀 수 있어요', await solo.page.locator('.solved-pop').isVisible());
  }

  // 2) 잘못된 코드
  await solo.page.goto(`${BASE}/join`);
  await solo.page.locator('.code-input').fill('0001');
  await solo.page.locator('.text-input').fill('테스트');
  await solo.page.getByRole('button', { name: '들어가기!' }).click();
  await solo.page.locator('.error-text').waitFor({ timeout: 10000 });
  ok('없는 코드를 넣으면 안내가 나와요', await solo.page.locator('.error-text').isVisible(), await solo.page.locator('.error-text').innerText());

  // 3) 선생님 수업 방: 윷놀이 (학생 5명, 여러 화면 크기)
  const T = await newPlayer('선생님');
  const code = await createClass(T, 'yut');
  ok('선생님이 수업 방을 만들면 4자리 코드와 QR이 나와요', /^\d{4}$/.test(code) && (await T.page.locator('.qr').isVisible()), code);
  const views = [undefined, { width: 820, height: 1180 }, { width: 390, height: 844 }, { width: 1180, height: 820 }, { width: 820, height: 1180 }];
  const S = [];
  for (let i = 0; i < 5; i++) {
    S.push(await newPlayer(`학생${i + 1}`, views[i]));
    await joinClass(S[i], code, ['보름달', '별똥별', '무지개', '해바라기', '솔방울'][i], i + 1);
  }
  ok('선생님 화면에 들어온 학생이 실시간으로 보여요', await waitFor(async () => (await studentsIn(T)) === 5), `${await studentsIn(T)}명`);
  ok('학생은 기다리는 화면을 봐요', (await S[2].page.locator('.wait-msg').innerText()).includes('모둠'));
  await shot(T, 'class-teacher-gathering');
  await shot(S[2], 'class-student-wait-phone');
  await T.page.getByRole('button', { name: '📺 크게 보여 주기' }).click();
  await sleep(400);
  await shot(T, 'class-teacher-bigcode');
  await T.page.locator('.big-code').click();

  await teacherClick(T, '🎲 랜덤으로 모둠 짓기');
  ok('랜덤으로 모둠을 지으면 모둠 카드가 생겨요', await waitFor(async () => (await T.page.locator('.group-card').count()) === 2), `${await T.page.locator('.group-card').count()}모둠`);
  ok('학생 화면에 우리 모둠 친구들이 보여요', await waitFor(async () => (await S[0].page.locator('.my-group li').count()) >= 2));
  await shot(S[1], 'class-student-grouped');
  await teacherClick(T, '🎲 다시 섞기');
  await teacherClick(T, '▶ 모두 시작!');
  ok('선생님이 모두 시작하면 학생 5명 모두 윷판으로 들어가요', await waitFor(async () => (await Promise.all(S.map((p) => p.page.locator('.yut-board').isVisible()))).every(Boolean)));
  ok('모둠 방에는 다시 시작 버튼이 없어요', (await S[0].page.getByRole('button', { name: '처음부터' }).count()) === 0);
  await shot(T, 'class-teacher-playing');
  await shot(S[0], 'class-yut-student');

  // 놀이 중에 늦게 온 학생은 기다린다
  const L = await newPlayer('늦은학생', { width: 820, height: 1180 });
  await joinClass(L, code, '늦은친구', 7);
  ok('놀이 중에 온 학생은 다음 판을 기다려요', (await L.page.locator('.wait-msg').innerText()).includes('다음 판'));
  ok('선생님 화면에 새로 온 학생 표시', await waitFor(async () => (await T.page.locator('.new-tag').count()) === 1));

  // 새로고침해도 내 모둠 판으로
  for (let i = 0; i < 4; i++) for (const p of S) await yutStep(p);
  await S[1].page.reload();
  ok('학생이 새로고침해도 내 모둠 놀이로 돌아와요', await S[1].page.locator('.yut-board').isVisible({ timeout: 15000 }).catch(() => false) || (await waitFor(() => S[1].page.locator('.yut-board').isVisible())));

  await playYut(S, '윷놀이 모둠 2개');
  ok('학생 결과 화면에는 다시 대결 대신 선생님 안내가 나와요', (await S[0].page.locator('.waiting-note').isVisible()) && (await S[0].page.getByRole('button', { name: /다시 대결/ }).count()) === 0);
  await shot(S[0], 'class-yut-result-student');
  ok('선생님 화면에 모둠별 결과가 모여요', await waitFor(async () => (await T.page.locator('.group-card.gs-finished').count()) === 2));
  await shot(T, 'class-teacher-results');

  await teacherClick(T, '🔁 같은 모둠으로 새 판');
  ok('같은 모둠으로 새 판: 학생 결과가 닫히고 새 윷판', await waitFor(async () => !(await S[3].page.locator('.result-card').isVisible()) && (await S[3].page.locator('.yut-board').isVisible())));
  await teacherClick(T, '⏹ 모두 멈추기');
  ok('모두 멈추면 학생들이 기다리는 화면으로 돌아가요', await waitFor(async () => (await Promise.all(S.map((p) => p.page.locator('.student-wait').isVisible()))).every(Boolean)));
  await teacherClick(T, '🎲 다시 섞기');
  ok('다시 섞으면 늦게 온 학생도 모둠에 들어가요', await waitFor(async () => (await L.page.locator('.my-group').isVisible())));

  // 내보내기
  const chip = T.page.locator('.student-chip', { hasText: '늦은친구' });
  await chip.locator('.kick').click();
  await T.page.locator('.modal').getByRole('button', { name: '내보내기', exact: true }).click();
  ok('선생님이 내보낸 학생은 수업 방에서 나가요', await waitFor(async () => (await L.page.getByText(/수업 방에 (없어요|들어갈 수 없어요)/).count()) > 0));
  await teacherClick(T, '🚪 수업 끝내기');
  await T.page.locator('.modal').getByRole('button', { name: '수업 끝내기' }).click();
  await T.page.waitForURL(/\/teacher/, { timeout: 10000 });
  ok('수업을 끝내면 학생 화면도 끝 안내로 바뀌어요', await waitFor(async () => (await S[0].page.getByText('수업이 끝났어요').count()) > 0 || (await S[0].page.getByText('수업 방에 들어갈 수 없어요').count()) > 0));
  for (const p of [T, L, ...S]) await p.ctx.close();

  // 4) 고누: 3명 → 2명 짝 + 1명 컴퓨터와 연습, 호박고누
  {
    const T2 = await newPlayer('선생님2');
    const c = await createClass(T2, 'gonu');
    await teacherClick(T2, '호박고누 (보통)');
    const ps = [];
    for (let i = 0; i < 3; i++) {
      ps.push(await newPlayer(`고누${i}`, i === 1 ? { width: 820, height: 1180 } : undefined));
      await joinClass(ps[i], c, ['해님', '달님', '별님'][i], i + 3);
    }
    await waitFor(async () => (await studentsIn(T2)) === 3);
    await teacherClick(T2, '🎲 랜덤으로 모둠 짓기');
    await teacherClick(T2, '▶ 모두 시작!');
    await waitFor(async () => (await Promise.all(ps.map(async (p) => (await p.page.locator('.gonu-board').isVisible()) || (await p.page.locator('.solo-banner').isVisible())))).every(Boolean));
    const soloP = [];
    const pair = [];
    for (const p of ps) ((await p.page.locator('.solo-banner').isVisible()) ? soloP : pair).push(p);
    ok('고누는 2명이 짝, 남은 1명은 컴퓨터와 연습해요', soloP.length === 1 && pair.length === 2);
    await shot(soloP[0] ?? ps[0], 'class-gonu-solo');
    await shot(pair[0] ?? ps[0], 'class-gonu-hobak');
    await playGonu(pair, '수업 방 호박고누');
    ok('선생님 화면에 고누 결과가 올라가요', await waitFor(async () => (await T2.page.locator('.group-card.gs-finished').count()) === 1));
    for (const p of [T2, ...ps]) await p.ctx.close();
  }

  // 5) 투호: 3명 한 모둠 동시에
  {
    const T3 = await newPlayer('선생님3');
    const c = await createClass(T3, 'tuho');
    const ps = [await newPlayer('T1'), await newPlayer('T2', { width: 820, height: 1180 }), await newPlayer('T3', { width: 844, height: 390 })];
    for (const [i, p] of ps.entries()) await joinClass(p, c, ['화살왕', '투호짱', '명중이'][i], i + 5 > 7 ? 0 : i + 5);
    await waitFor(async () => (await studentsIn(T3)) === 3);
    await teacherClick(T3, '🎲 랜덤으로 모둠 짓기');
    await teacherClick(T3, '▶ 모두 시작!');
    await ps[0].page.locator('.tuho-svg').waitFor({ timeout: 15000 });
    await sleep(800);
    await shot(ps[2], 'class-tuho-phone-landscape');
    await playTuho(ps);
    await shot(ps[0], 'class-tuho-result');
    for (const p of [T3, ...ps]) await p.ctx.close();
  }

  // 6) 산가지: 2명
  {
    const T4 = await newPlayer('선생님4');
    const c = await createClass(T4, 'sangaji');
    const ps = [await newPlayer('S1'), await newPlayer('S2', { width: 820, height: 1180 })];
    for (const [i, p] of ps.entries()) await joinClass(p, c, ['셈쟁이', '막대기'][i], i + 6);
    await waitFor(async () => (await studentsIn(T4)) === 2);
    await teacherClick(T4, '🎲 랜덤으로 모둠 짓기');
    await teacherClick(T4, '▶ 모두 시작!');
    await ps[0].page.locator('.sangaji-svg').waitFor({ timeout: 15000 });
    await shot(ps[1], 'class-sangaji-portrait');
    await playSangaji(ps);
    ok('선생님 화면에 산가지 결과가 올라가요', await waitFor(async () => (await T4.page.locator('.group-card.gs-finished').count()) === 1));
    for (const p of [T4, ...ps]) await p.ctx.close();
  }
} catch (e) {
  ok('예상하지 못한 오류 없이 끝나요', false, e.stack);
} finally {
  await browser.close();
}

if (errors.length) {
  console.log('\n브라우저 오류:');
  for (const e of [...new Set(errors)].slice(0, 30)) console.log('  ' + e);
}
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
process.exit(failed.length || errors.length ? 1 : 0);
