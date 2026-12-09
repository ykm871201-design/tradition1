# 우리 전통놀이터

초등학교 3학년 친구들이 태블릿에서 **윷놀이 · 고누놀이 · 투호놀이 · 산가지놀이**를 혼자 연습하거나,
4자리 참여 코드로 친구와 실시간 대결할 수 있는 웹앱입니다.

- 회원가입·로그인 없음 (Firebase 익명 로그인), 실명 등 개인정보를 모으지 않음 (별명 + 캐릭터만)
- 모든 화면 한국어, 큰 터치 버튼, PC · 태블릿 가로/세로 · 휴대폰 대응
- 효과음은 Web Audio로 직접 만들어서 외부 파일·유료 API를 쓰지 않음

## 기술 구성

| 영역 | 사용 |
| --- | --- |
| 화면 | React 19 + TypeScript + Vite |
| 실시간 데이터 | Firebase Realtime Database (Spark 무료 요금제) |
| 로그인 | Firebase Anonymous Auth |
| 서버 검증 | Vercel Functions (`api/game.ts`) + Firebase Admin SDK |
| 배포 | Vercel (서울 리전 `icn1`) |

Supabase와 Cloud Firestore는 쓰지 않습니다.

### 폴더

```
shared/    놀이 규칙 엔진 (화면과 서버가 같은 코드를 씀)
server/    Admin SDK 초기화, 방·놀이 API 로직, 로컬 개발용 API 서버
api/       Vercel Functions (game: 모든 요청, cleanup: 오래된 방 정리 Cron)
src/       화면 (pages, games, components, lib)
tests/     unit(규칙), integration(API+에뮬레이터), rules(보안 규칙), e2e(여러 브라우저)
database.rules.json  Realtime Database 보안 규칙
firebase.json        규칙 배포·에뮬레이터 설정
```

### 데이터 구조 (Realtime Database)

```
roomCodes/{code}            { roomId, at }               ← 서버만 읽고 씀
rooms/{roomId}              방 정보(놀이, 방장, 상태, 인원, 설정)
players/{roomId}/{uid}      { name, avatar, joinedAt, presence{online,lastSeen} }
gameStates/{roomId}         현재 놀이 상태(차례, 말 위치, 점수, 시간)
gameActions/{roomId}/{id}   중복 요청 방지 기록                ← 서버만 읽고 씀
results/{roomId}            결과(순위)
```

### 보안 원칙

- 로그인하지 않은 접근은 모두 거부, 방 데이터는 **그 방 참가자만** 읽을 수 있음
- 브라우저가 직접 쓸 수 있는 곳은 **자기 접속 상태(presence)** 한 곳뿐
- 윷 던지기 결과(서버 난수), 말 이동, 고누 수, 투호 점수, 산가지 정답, 승패는 모두 Vercel Function이
  Firebase ID 토큰을 확인한 뒤 서버에서 계산해 저장 → 학생이 다른 사람의 점수나 상태를 바꿀 수 없음
- 요청마다 `actionId`로 중복을 막고, 차례제 놀이는 버전 번호로 늦게 온 요청을 거절
- 서비스 계정 비밀키는 **Vercel 서버 환경변수로만** 넣습니다. 저장소·프론트엔드에 넣지 않습니다.

### 안정성

- 접속 끊김: `onDisconnect`로 접속 상태 표시, 새로고침하면 같은 방·같은 판으로 자동 복귀
- 방장이 25초 넘게 끊기면 다른 친구에게 방장 자동 이전
- 차례인 친구가 40초 넘게 끊기면 윷놀이는 차례 넘김, 고누는 기권 처리
- 투호·산가지 제한 시간은 Firebase 서버 시간 기준으로 계산
- 놀이 중에는 새 참가 불가, 정원 초과 시 참가 불가 (트랜잭션으로 동시 참가도 안전)
- 3시간 지난 방은 매일 Cron(`/api/cleanup`)과 방 생성 시 일부 확률로 정리

## 로컬에서 실행하기

```bash
npm install
```

에뮬레이터(실제 Firebase 프로젝트 없이 개발):

```bash
npm run emulators
```

```bash
FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_PROJECT_ID=demo-tradition npm run dev:api
```

```bash
VITE_USE_EMULATOR=true npm run dev
```

브라우저에서 `http://localhost:5173` 을 열어요. 같은 와이파이의 태블릿에서는 `http://<내 PC IP>:5173`.

## 테스트

```bash
npm test                # 규칙 엔진 단위 테스트
npm run test:rules      # 보안 규칙 테스트 (에뮬레이터 자동 실행)
npm run test:api        # API 통합 테스트 (에뮬레이터가 켜져 있어야 함)
npm run test:e2e        # 여러 브라우저로 실제 대결 (에뮬레이터 + dev:api + dev 실행 중이어야 함)
```

E2E 테스트는 윷놀이 3명 대결(새로고침 복귀, 정원 초과, 놀이 중 참가 막기, 방장 이전 포함),
우물고누·호박고누, 투호 3명 동시, 산가지 대결, 그리고 혼자 하기 4가지를 끝까지 진행해 봅니다.

## 배포하기

### 1. Firebase (무료 Spark 요금제)

1. Firebase 콘솔에서 프로젝트 만들기 (Google 애널리틱스는 꺼도 됨)
2. **Authentication → 로그인 방법 → 익명** 사용 설정
3. **Realtime Database 만들기** (위치: `asia-southeast1` 싱가포르 권장, 잠금 모드로 시작)
4. 프로젝트 설정 → 내 앱 → 웹 앱 추가 → 설정값을 `VITE_FIREBASE_*` 에 사용
5. 보안 규칙 배포:
   ```bash
   npx firebase login
   ```
   ```bash
   npx firebase deploy --only database --project <프로젝트ID>
   ```
6. 프로젝트 설정 → 서비스 계정 → **새 비공개 키 생성** → 받은 JSON 파일은 저장소에 넣지 말고
   아래 Vercel 환경변수에만 붙여 넣은 뒤 컴퓨터에서 지워요.

### 2. Vercel

1. 이 GitHub 저장소로 Vercel 프로젝트 만들기 (프레임워크: Vite, 설정은 `vercel.json`에 있음)
2. 환경변수 (`.env.example` 참고)
   - 공개: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`,
     `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
   - 비밀(서버 전용): `FIREBASE_SERVICE_ACCOUNT` (JSON 또는 base64), `FIREBASE_DATABASE_URL`,
     `FIREBASE_PROJECT_ID`, `CRON_SECRET`
3. 배포 후 Firebase 콘솔 → Authentication → 설정 → **승인된 도메인**에 Vercel 주소 추가

### 무료 요금제 안에서 쓰기

- 한 반(30명 안팎) 기준: 화면은 필요한 경로만 구독하고(방·참가자·놀이 상태·결과), 놀이 상태는 작게 저장
- 로컬 부하 확인: 32명이 8개 방에서 동시에 화살 10개씩 던지기 → 요청 360개, 오류 0개, 응답 p95 약 85ms
- Spark 요금제 한도(동시 접속 100, 저장 1GB, 월 10GB 전송)를 넘지 않도록 오래된 방은 자동 삭제

## 놀이 규칙 요약 (어린이용으로 단순화한 점은 각 놀이의 ‘놀이 방법’에 표시)

- **윷놀이**: 컴퓨터/개인전 2~4명/2대2 팀전, 빠른 놀이(말 2개, 기본)·일반 놀이(말 4개). 빽도 없음.
  지름길, 잡으면 한 번 더, 윷·모 한 번 더, 업기.
- **고누놀이**: 우물고누(쉬움), 호박고누(보통). 움직일 수 있는 곳 초록 표시, 상대를 못 움직이게 하면 승리,
  같은 모양 3번 반복 또는 수가 너무 길어지면 무승부.
- **투호놀이**: 끌어서 조준, 포물선 비행, 화살 10개, 90초, 들어가면 1점, 동점은 공동 순위.
- **산가지놀이**: 쉬움·보통·어려움 각 5문제(물고기, 삼각형, 정사각형, 모양, 성냥개비 식).
  끌어서 옮기기·돌리기, 되돌리기, 처음으로, 힌트(혼자 하기만). 대결은 같은 3문제 3분, 푼 문제 수 → 시간 순.
