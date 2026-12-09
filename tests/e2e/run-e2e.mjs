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

async function createRoom(p, game, name) {
  await p.page.goto(`${BASE}/play/${game}/online`);
  await p.page.locator('.text-input').fill(name);
  await p.page.getByRole('button', { name: '방 만들기!' }).click();
  await p.page.waitForURL(/\/room\//, { timeout: 15000 });
  await p.page.locator('.code-big').waitFor();
  const code = (await p.page.locator('.code-big').innerText()).replace(/\D/g, '');
  return code;
}
async function joinRoom(p, code, name, avatar = 1) {
  await p.page.goto(`${BASE}/join`);
  await p.page.locator('.code-input').fill(code);
  await p.page.locator('.text-input').fill(name);
  await p.page.locator('.avatar-choice').nth(avatar).click();
  await p.page.getByRole('button', { name: '들어가기!' }).click();
  await p.page.waitForURL(/\/room\//, { timeout: 15000 });
}
async function startGame(host) {
  const btn = host.page.getByRole('button', { name: '▶ 놀이 시작!' });
  await btn.waitFor({ timeout: 10000 });
  await btn.click();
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
      await dest.first().dispatchEvent('click');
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

  // 3) 윷놀이 3명 개인전 + 새로고침 재접속 + 다시 대결
  const A = await newPlayer('A');
  const B = await newPlayer('B', { width: 820, height: 1180 });
  const C = await newPlayer('C', { width: 390, height: 844 });
  const code = await createRoom(A, 'yut', '보름달');
  ok('방을 만들면 4자리 코드가 생겨요', /^\d{4}$/.test(code), code);
  await joinRoom(B, code, '별똥별', 2);
  await joinRoom(C, code, '무지개', 3);
  await A.page.locator('.lobby-player:not(.empty)').nth(2).waitFor({ timeout: 10000 });
  ok('대기실에 3명이 실시간으로 보여요', (await A.page.locator('.lobby-player:not(.empty)').count()) === 3);
  await shot(A, 'lobby-host');
  await shot(C, 'lobby-phone');
  // 방장 인원 제한: 3명으로 줄이고 4번째가 못 들어오는지
  await A.page.locator('.seg button', { hasText: /^3명$/ }).click().catch(() => {});
  await sleep(600);
  const D = await newPlayer('D');
  await D.page.goto(`${BASE}/join`);
  await D.page.locator('.code-input').fill(code);
  await D.page.locator('.text-input').fill('초승달');
  await D.page.getByRole('button', { name: '들어가기!' }).click();
  await D.page.locator('.error-text').waitFor({ timeout: 10000 }).catch(() => {});
  ok('정원이 차면 더 못 들어와요', await D.page.locator('.error-text').isVisible(), await D.page.locator('.error-text').innerText().catch(() => ''));

  await startGame(A);
  await A.page.locator('.yut-board').waitFor({ timeout: 10000 });
  await B.page.locator('.yut-board').waitFor({ timeout: 10000 });
  ok('시작하면 모두의 화면이 윷판으로 바뀌어요', await C.page.locator('.yut-board').isVisible({ timeout: 10000 }));

  // 놀이 중 들어오기 막기
  await D.page.reload();
  await D.page.locator('.code-input').fill(code);
  await D.page.locator('.text-input').fill('초승달');
  await D.page.getByRole('button', { name: '들어가기!' }).click();
  await D.page.locator('.error-text').waitFor({ timeout: 10000 }).catch(() => {});
  ok('놀이 중에는 새로 못 들어와요', await D.page.locator('.error-text').isVisible(), await D.page.locator('.error-text').innerText().catch(() => ''));

  // 몇 번 진행 후 B 새로고침
  for (let i = 0; i < 6; i++) for (const p of [A, B, C]) await yutStep(p);
  await shot(A, 'yut-landscape');
  await shot(B, 'yut-portrait');
  await shot(C, 'yut-phone');
  await B.page.reload();
  await B.page.locator('.yut-board').waitFor({ timeout: 15000 });
  ok('새로고침해도 같은 방·같은 판으로 돌아와요', await B.page.locator('.yut-board').isVisible());

  await playYut([A, B, C], '윷놀이 3명');
  await shot(A, 'yut-result');
  await A.page.getByRole('button', { name: /대기실로/ }).click();
  await B.page.locator('.lobby').waitFor({ timeout: 10000 }).catch(() => {});
  ok('방장이 대기실로 가면 모두 같은 방 대기실로 돌아가요', await B.page.locator('.lobby').isVisible());

  // 방장이 나가면 방장 넘기기
  await A.page.locator('.topbar .icon-btn').first().click();
  await A.page.getByRole('button', { name: /나가기/ }).last().click();
  await sleep(1500);
  const crownB = await B.page.locator('.lobby-player.me .crown').count();
  const crownC = await C.page.locator('.lobby-player.me .crown').count();
  ok('방장이 나가면 다른 친구가 방장이 돼요', crownB + crownC === 1);
  for (const p of [A, B, C, D]) await p.ctx.close();

  // 4) 고누 (우물고누, 호박고누)
  for (const variant of ['umul', 'hobak']) {
    const P = await newPlayer('G1');
    const Q = await newPlayer('G2', { width: 820, height: 1180 });
    const c = await createRoom(P, 'gonu', '해님');
    await joinRoom(Q, c, '달님', 4);
    if (variant === 'hobak') {
      await P.page.locator('.seg button', { hasText: '호박고누' }).click();
      await sleep(500);
    }
    await startGame(P);
    await P.page.locator('.gonu-board').waitFor({ timeout: 10000 });
    await Q.page.locator('.gonu-board').waitFor({ timeout: 10000 });
    await sleep(400);
    await shot(P, `gonu-${variant}`);
    await shot(Q, `gonu-${variant}-portrait`);
    await playGonu([P, Q], variant === 'umul' ? '우물고누' : '호박고누');
    await shot(P, `gonu-${variant}-result`);
    if (variant === 'umul') {
      await P.page.getByRole('button', { name: /다시 대결/ }).click();
      await sleep(1500);
      const fresh = !(await Q.page.locator('.result-card').isVisible()) && (await Q.page.locator('.gonu-board').isVisible());
      ok('다시 대결을 누르면 같은 친구와 바로 새 판이 시작돼요', fresh);
    }
    await P.ctx.close();
    await Q.ctx.close();
  }

  // 5) 투호 3명 동시
  {
    const ps = [await newPlayer('T1'), await newPlayer('T2', { width: 820, height: 1180 }), await newPlayer('T3', { width: 844, height: 390 })];
    const c = await createRoom(ps[0], 'tuho', '화살왕');
    await joinRoom(ps[1], c, '투호짱', 5);
    await joinRoom(ps[2], c, '명중이', 6);
    await startGame(ps[0]);
    await ps[0].page.locator('.tuho-svg').waitFor({ timeout: 10000 });
    await sleep(5000);
    await shot(ps[0], 'tuho');
    await shot(ps[2], 'tuho-phone-landscape');
    await playTuho(ps);
    await shot(ps[0], 'tuho-result');
    for (const p of ps) await p.ctx.close();
  }

  // 6) 산가지 2명
  {
    const ps = [await newPlayer('S1'), await newPlayer('S2', { width: 820, height: 1180 })];
    const c = await createRoom(ps[0], 'sangaji', '셈쟁이');
    await joinRoom(ps[1], c, '막대기', 7);
    await startGame(ps[0]);
    await ps[0].page.locator('.sangaji-svg').waitFor({ timeout: 15000 });
    await sleep(4500);
    await shot(ps[0], 'sangaji-online');
    await shot(ps[1], 'sangaji-online-portrait');
    await playSangaji(ps);
    await shot(ps[0], 'sangaji-result');
    for (const p of ps) await p.ctx.close();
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
