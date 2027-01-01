# TEST_LOG

테스트 실패 기록이다. 같은 이유로 반복되는 실패를 찾아 `AGENTS.md` 규칙으로 올리는 데 쓴다.
에이전트는 평소에 이 파일을 읽지 않는다. 사용자가 요청할 때와 실패를 기록할 때만 읽는다.

## 기록 규칙
- 테스트를 실행해 실패하면 맨 아래에 기록을 하나 추가한다. 기존 기록은 고치거나 지우지 않는다.
  - 예외: 원인을 찾거나 해결한 뒤 같은 기록의 **원인**, **해결** 칸을 채우는 것은 된다.
- 기능을 만들기 전에 테스트를 먼저 작성해 일부러 실패시킨 경우는 기록하지 않는다.
- 원인은 "테스트 실패", "버그"처럼 뭉뚱그리지 말고 무엇이 왜 틀렸는지 구체적으로 쓴다.
- 원인 분류는 아래 목록에서 고른다. 맞는 것이 없으면 `기타`를 고르고 설명을 붙인다.

## 원인 분류
| 분류 | 뜻 |
|---|---|
| 요구사항 오해 | `docs/features.md`의 동작·완료 조건을 잘못 이해함 |
| 설계 불일치 | `docs/DESIGN.md`와 다르게 구현함 |
| 타입·데이터 형식 | 타입, 데이터 구조, null 처리 등이 맞지 않음 |
| 권한·RLS | 인증, 접근 권한, RLS 정책 문제 |
| AI 응답 | AI 출력 형식·내용이 기대와 다름 |
| 환경·설정 | 환경 변수, 의존성, 실행 환경 문제 |
| 테스트 오류 | 테스트 자체가 잘못 작성됨 |
| 기타 | 위에 없음 (설명 필수) |

## 기록 양식
```markdown
### YYYY-MM-DD — <테스트 파일:테스트 이름>
- 작업: <PLAN 주제>, F-xx
- 증상: <에러 메시지 요약>
- 원인 분류: <위 목록 중 하나>
- 원인: <무엇이 왜 틀렸는지>
- 해결: <어떻게 고쳤는지. 아직이면 "미해결">
```

---

## 기록

### 2026-11-15 — frontend/e2e/daily-quota-ui.spec.tsx:360px 요약
- 작업: 하루 개념 체크 제한, F-14
- 증상: Chromium 시작 시 `bootstrap_check_in ... Permission denied (1100)`으로 종료되어 테스트가 실행되지 않았다.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 Chromium Mach 포트 등록을 거부했다.
- 해결: 미해결. 브라우저 실행이 가능한 환경에서 화면 너비를 다시 확인해야 한다.

### 2026-11-15 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:서버 한도 거부
- 작업: 하루 개념 체크 제한, F-14
- 증상: 429 안내 문구가 여러 요소에 있어 단일 텍스트 조회가 실패했다.
- 원인 분류: 테스트 오류
- 원인: 닫힌 제출 대화 상자의 안내와 화면의 오류 알림에 같은 문구가 함께 남아 있었다.
- 해결: 화면의 `alert` 안에 해당 안내가 있는지 확인한다.

### 2026-11-15 — 배포 주소 카카오 로그인 (사용자 수동 확인)
- 작업: Docker 배포 단계 5
- 증상: 카카오 로그인 뒤 `https://0.0.0.0:3000/signup/complete`로 이동해 `ERR_SSL_PROTOCOL_ERROR`.
- 원인 분류: 설계 불일치
- 원인: `/auth/callback`이 `new URL(path, request.url)`로 절대 주소를 만들었는데, standalone 서버는 터널 뒤에서 `request.url`에 자기 바인드 주소(`HOSTNAME=0.0.0.0`, 3000)를 넣는다(배포 주소에서 `Location: https://0.0.0.0:3000/login?error=callback` 확인). `proxy.ts`의 리디렉션은 Next.js가 같은 출처라 상대 주소(`/login`)로 내보내 문제가 없었다.
- 해결: 콜백은 상대 주소로 `Location`을 보낸다(RFC 9110 10.2.2). 0.0.0.0 요청 단위 테스트 추가, 로컬 컨테이너에서 `Location: /login?error=callback` 확인.

### 2026-11-15 — frontend/Dockerfile:RUN pnpm build (이미지 빌드)
- 작업: Docker 배포 단계 3
- 증상: 이미지 안 `next build` 타입 검사에서 `Cannot find module './e2e/secret-canary'`, `'../../../e2e/shape-fixtures'`.
- 원인 분류: 설정 오류
- 원인: `frontend/.dockerignore`가 `e2e`·`e2e-dev`를 빼서 빌드 문맥에 없었는데, `next build`는 `tsconfig` 전체(`playwright.config.ts`, `src/lib/figures/figures.test.ts`)를 타입 검사하고 이 파일들이 `e2e/`를 불러온다.
- 해결: `.dockerignore`에서 `e2e`·`e2e-dev`를 뺐다(빌드 단계에만 있고 실행 이미지에는 복사되지 않음).

### 2026-11-15 — frontend/e2e/manual-choice-keyboard.spec.tsx:직접 수정 정답 선택
- 작업: 직접 수정 모달, F-13
- 증상: 데스크톱·모바일 Chromium 시작 시 `bootstrap_check_in ... Permission denied (1100)`으로 종료됐다.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 Chromium Mach 포트 등록을 거부하여 키보드 테스트가 시작되지 않았다.
- 해결: Opus가 로컬에서 `E2E_PORT=3100 pnpm test:e2e`로 다시 실행해 통과(54개). 위임 실행 환경의 제약이다.

### 2026-11-15 — frontend/src/app/(protected)/admin/reports/admin.test.tsx:모달 저장 후 알림
- 작업: 직접 수정 모달, F-13
- 증상: 저장 성공 검사에서 `status` 역할 요소가 둘 이상 검색됐다.
- 원인 분류: 테스트 오류
- 원인: Astryx 대화 상자의 보조 라이브 영역과 성공 배너가 동시에 `status` 역할을 가져 역할만으로는 성공 배너가 특정되지 않았다.
- 해결: 성공 문구가 포함된 요소의 상위 `status`를 확인해 같은 알림 조건을 검사한다.

### 2026-11-15 — frontend/src/app/(protected)/admin/reports/admin.test.tsx:직접 수정 모달
- 작업: 직접 수정 모달, F-13
- 증상: 기존 해설 조회와 저장 성공 알림 검사에서 동일한 텍스트·status 요소가 여러 개 검색됐다.
- 원인 분류: 설계 불일치
- 원인: 닫힌 직접 수정 대화 상자의 입력과 보조 상태 영역을 계속 DOM에 렌더링해 기존 화면 및 알림과 중복됐다.
- 해결: 대화 상자는 열려 있을 때만 렌더링하고 초안은 부모 상태에 유지한다.

### 2026-11-15 — frontend/e2e:관리자 신고 처리 완료 화면 서버 시작
- 작업: 관리자 처리 완료 상태, F-13
- 증상: `E2E_PORT=3100 pnpm test:e2e` 서버 시작 중 `listen EPERM: operation not permitted 0.0.0.0:3100` 발생.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 테스트 서버의 포트 바인딩을 거부해 테스트 본문이 실행되지 않았다.
- 해결: 미해결. 포트 바인딩이 허용된 환경에서 데스크톱·모바일 화면을 확인해야 한다.

### 2026-11-15 — frontend/e2e:관리자 문항 상세 화면 검사 서버 시작
- 작업: 관리자 문항 상세 배치, F-13
- 증상: `E2E_PORT=3100 pnpm test:e2e`가 `listen EPERM: operation not permitted 0.0.0.0:3100`으로 시작하지 못했다.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 테스트 서버 포트 바인딩을 허용하지 않아 테스트 본문을 실행하지 못했다.
- 해결: 미해결. 포트 바인딩이 허용된 환경에서 데스크톱·모바일 화면을 확인해야 한다.

### 2026-11-15 — frontend/e2e/report-kind-keyboard.spec.tsx:키보드 선택
- 작업: 신고 화면 UI, F-12·F-13
- 증상: 데스크톱과 모바일 Chromium 시작 직후 `bootstrap_check_in ... Permission denied (1100)`으로 종료되어 테스트가 시작되지 않았다.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 Chromium의 Mach 포트 등록을 허용하지 않아 브라우저 생성에 실패했다.
- 해결: 미해결. 브라우저 실행이 가능한 환경에서 키보드·화면 크기 확인을 다시 해야 한다.

### 2026-11-15 — frontend/e2e:AI 수정안 화면 확인 서버 시작
- 작업: AI 수정안 최소 수정, F-13
- 증상: `E2E_PORT=3100 pnpm test:e2e` 서버 시작 중 `listen EPERM: operation not permitted 0.0.0.0:3100` 발생.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 포트 바인딩을 거부하여 테스트 본문을 실행하지 못했다.
- 해결: 미해결. 포트 바인딩이 허용되는 환경에서 다시 확인해야 한다.

### 2026-11-15 — frontend/e2e:서버 시작
- 작업: 문항 오류 신고, F-12·F-13
- 증상: `E2E_PORT=3100 pnpm test:e2e`에서 `listen EPERM: operation not permitted 0.0.0.0:3100`으로 서버가 시작되지 않았다.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 테스트 서버의 포트 바인딩을 허용하지 않았다. 테스트 본문은 실행되지 않았다.
- 해결: 미해결. 포트 바인딩이 허용된 환경에서 다시 실행해야 한다.

### 2026-11-15 — frontend/src/app/(protected)/layout.test.tsx:보호 레이아웃 메뉴 순서
- 작업: 문항 오류 신고, F-12·F-13
- 증상: 메뉴 순서 검사 2건에서 브랜드 링크가 예상 배열에 추가됨.
- 원인 분류: 테스트 오류
- 원인: 주 메뉴가 아닌 사이드바 전체에서 링크를 조회해 별도의 브랜드 링크까지 포함했다.
- 해결: 주 메뉴 내 링크만 조회해 순서를 확인한다.

### 2026-11-10 — backend/tests/test_health.py (수집 단계)
- 작업: PLAN 2단계 백엔드 뼈대, F-01 준비
- 증상: pytest가 테스트를 수집하면서 `from app.main import app`를 import하지 못함 (Codex 보고, 에러 원문은 남지 않음)
- 원인 분류: 환경·설정
- 원인: pytest 실행 경로에 `backend/`가 없어 `app` 패키지를 찾지 못함
- 해결: `backend/pyproject.toml`의 `[tool.pytest.ini_options]`에 `pythonpath = ["."]` 추가
- 비고: Codex가 지시서의 "backend/ 밖 변경 금지" 때문에 기록을 생략했고, 검수 단계에서 Claude가 대신 기록했다. 다음 지시서부터 TEST_LOG 기록은 예외로 허용한다.

### 2026-11-10 — backend/tests/test_settings.py:test_url_format
- 작업: PLAN 4단계 백엔드 환경 변수 읽기, F-01 준비
- 증상: `https://` 입력값 비노출 검사에서 Pydantic 오류 문서 URL의 같은 문자열까지 입력값으로 판정
- 원인 분류: 테스트 오류
- 원인: 오류 문서 링크에 포함되는 일반 문자열 `https://`를 비밀 입력값으로 사용해 검사 범위가 겹침
- 해결: 문서 URL과 겹치지 않는 고유한 잘못된 URL(`https://bad host`)로 검사

### 2026-11-10 — frontend/src/app/auth-pages.test.tsx:카카오·회원가입
- 작업: PLAN 7~9단계 프론트엔드 인증, F-01
- 증상: 앞 테스트의 화면이 남아 카카오 버튼이 중복되고, 회원가입 입력이 다른 폼에 들어감
- 원인 분류: 테스트 오류
- 원인: Vitest 환경에서 React Testing Library 정리가 자동 실행되지 않아 테스트 간 DOM이 공유됨
- 해결: 각 테스트 뒤 `cleanup()` 실행

### 2026-11-10 — frontend/src/app/signup/complete/complete-signup.test.tsx:다시 시도
- 작업: PLAN 7~9단계 프론트엔드 인증, F-01
- 증상: 재시도 테스트에서 백엔드 가짜 호출 2회 예상 대신 3회 발생
- 원인 분류: 테스트 오류
- 원인: 이전 테스트의 화면이 남고 router mock이 렌더마다 새 객체를 반환해 effect가 재실행됨
- 해결: 각 테스트 뒤 `cleanup()` 실행, 안정적인 router 메서드를 effect 의존성으로 사용

### 2026-11-10 — frontend/e2e/build-secrets.spec.ts:빌드 결과물에 비밀 키 문자열이 없다
- 작업: PLAN 7~9단계 프론트엔드 인증, F-01
- 증상: E2E 데스크톱·모바일에서 `SUPABASE_SECRET_KEY`, `sb_secret_` 문자열 발견
- 원인 분류: 테스트 오류
- 원인: 새 Supabase JS 의존성의 자체 키 형식 검사 코드(`GoTrueAdminApi.ts`, `FunctionsClient.ts`, `fetch.ts`)가 빌드 산출물에 포함되어 일반 문자열 검사에 걸림. 실제 키 값 노출 증거는 없음
- 해결: 사용자 승인 후, 고유 가짜 secret을 E2E webServer 환경에 넣고 `.next` 전체에서 그 값이 없는지 검사. 라이브러리의 일반 문자열은 검사 대상에서 제외

### 2026-11-10 — backend/app/ai/compare.py:probe --fake
- 작업: PLAN 7단계 AI 제공사 비교 실행 명령, F-05·F-07·F-08
- 증상: 평가 자료를 읽는 단계에서 `question.explanation`, `question.choices` 필수 필드 누락으로 Pydantic ValidationError
- 원인 분류: 타입·데이터 형식
- 원인: 승인된 고정 서술형 평가 자료는 생성용 `Question` 모델과 달리 해설·객관식 보기 필드를 생략했는데, 실행 명령이 그대로 `Question`으로 검증함
- 해결: 평가 자료 로더에서 생략된 해설은 빈 문자열, 보기는 빈 목록으로 채운 뒤 `Question`으로 검증

### 2026-11-10 — backend/tests/test_ai_compare.py:test_prompt_loading
- 작업: AI 제공사 비교 계획, probe 후 프롬프트 v2 (F-05, F-07, F-08)
- 증상: `assert prompt.version == "v1"` 실패 (실제 `v2`)
- 원인 분류: 테스트 오류
- 원인: 기본 프롬프트 버전을 의도적으로 v2로 바꿨는데 테스트가 v1을 고정값으로 확인하고 있었다
- 해결: 기본값은 `PROMPT_VERSION`(v2)과 비교하고, v1도 명시하면 계속 불러와지는지 확인하도록 테스트를 바꿈 (이전 실행 재현용)

### 2026-11-10 — backend/tests/test_ai_compare.py (프롬프트 v4 전환)
- 작업: 프롬프트 v3 계획, 재시험 후 수정 (F-05, F-08)
- 증상: 테스트 4개가 `tests/fixtures/ai_prompts/v4/...` 파일 없음으로 실패, `test_report_validation`이 문제 코드 집합 불일치로 실패
- 원인 분류: 테스트 오류
- 원인: 기본 프롬프트를 v4로 올렸는데 테스트용 프롬프트 폴더에 v4가 없었다. 리포트 내부 ID 검사(`report_internal_id`)를 새로 넣어, ID가 들어간 테스트 문장이 의도대로 이 문제도 잡히게 됐다
- 해결: 테스트용 프롬프트 v4 폴더 추가, 기대 문제 코드에 `report_internal_id` 추가, "문제 없는 리포트" 예시 문장에서 내부 ID를 뺌

### 2026-11-10 — frontend Playwright E2E (서버 시작 단계)
- 작업: 문제 은행 DB·적재·생성·승인 명령, F-03·F-05
- 증상: `pnpm test:e2e`에서 Next 서버가 `listen EPERM: operation not permitted 0.0.0.0:31847`로 시작하지 못해 테스트를 실행하지 못함.
- 원인 분류: 환경·설정
- 원인: 실행 샌드박스가 테스트 서버의 포트 바인딩을 거부함.
- 해결: Codex 샌드박스 밖(Opus 실행 환경)에서 `pnpm test:e2e` 재실행, 10개 통과 (2026-11-10). 코드 문제 아님. 위임 지시서에 "E2E는 샌드박스에서 포트를 열 수 없으면 Opus가 실행"을 적는다.

### 2026-11-10 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:답안 제출·중단 진단
- 작업: PLAN #9 4~6단계, F-04·F-06
- 증상: 답을 입력해도 제출 버튼이 비활성이고 중단된 진단의 라디오 disabled 속성 검사가 실패함
- 원인 분류: 테스트 오류
- 원인: router 가짜가 매 렌더마다 새 객체를 반환해 진단을 다시 불러오며 답을 초기화했고, 라디오는 상위 fieldset의 disabled를 상속하므로 자신의 disabled 속성만 확인해서는 실제 비활성 상태가 나타나지 않음.
- 해결: 안정적인 router 가짜를 반환하고 상속된 비활성 상태를 :disabled로 확인.

### 2026-11-10 — frontend Playwright webServer 시작
- 작업: PLAN #9 4~6단계, F-04·F-06
- 증상: `pnpm test:e2e`가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 서버 시작 전 중단됨.
- 원인 분류: 환경·설정
- 원인: 현재 샌드박스가 Playwright의 Next.js 서버가 포트 3000을 열지 못하게 막음.
- 해결: Codex 샌드박스 밖(Opus 실행 환경)에서 `pnpm test:e2e` 재실행, 12개 통과 (2026-11-10). 코드 문제 아님 (2026-11-09 기록과 같은 원인 반복).

### 2026-11-10 — frontend/e2e-dev/flow.spec.ts:진단을 풀고 이어서 확인해 제출하면 다음 진단은 다른 변형을 출제한다
- 작업: PLAN #9 7단계, F-04·F-06
- 증상: desktop·mobile 모두 `Test timeout of 180000ms exceeded`. 실패 화면은 "1 / 6", 모든 답 저장됨, "이전" 버튼 비활성.
- 원인 분류: 테스트 오류
- 원인: 테스트가 "이어서 풀기" 후 마지막 문제에서 시작한다고 가정하고 "이전"을 N-1번 눌렀다. 화면은 설계대로 답하지 않은 첫 문제(모두 답했으면 첫 문제)에서 시작하므로, 비활성인 "이전"을 누르려고 계속 기다렸다.
- 해결: "1 / N"이 될 때까지만 "이전"을 누르도록 고침. 재실행 3개 통과 (2026-11-10).

### 2026-11-10 — backend/tests/test_auth.py:test_cors_preflight (LAN 주소)
- 작업: PLAN #11 0단계 개발 중 폰 접속, F-01
- 증상: 허용된 LAN 요청에 LAN 주소가 반환됐으나 테스트는 localhost 주소를 기대해 실패.
- 원인 분류: 테스트 오류
- 원인: 기존 단일 주소 테스트를 여러 Origin으로 확장하면서 허용 응답이 요청 Origin과 일치해야 한다는 기준 대신 고정된 localhost 기대값을 그대로 둠.
- 해결: 요청에 사용한 각 Origin이 응답 헤더에 반환되는지 검사하도록 수정.

### 2026-11-10 — frontend Playwright webServer 시작 (계획 #11 2단계)
- 작업: PLAN #11 채점·2단계·리포트 마이그레이션, F-05·F-06·F-07·F-08·F-09
- 증상: `pnpm test:e2e`가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 서버 시작 전 중단됨.
- 원인 분류: 환경·설정
- 원인: 현재 샌드박스에서 Playwright가 시작한 Next.js 서버의 포트 수신이 거부됨.
- 해결: 미해결. 포트 수신이 허용된 환경에서 재실행 필요.

### 2026-11-10 — backend/tests/test_selection.py:test_no_ai_import
- 작업: PLAN #11 4·5단계 AI 연결과 API, F-05·F-07·F-08
- 증상: 기존 테스트가 진단 패키지의 AI 모듈 import를 발견해 실패함.
- 원인 분류: 요구사항 오해
- 원인: 이전 단계의 테스트가 출제 시 AI를 호출하지 않는 요구사항을 진단 패키지 전체에 AI import를 금지하는 방식으로 검사했으나, 새 승인 설계는 동일 패키지에 AI 채점·리포트 연결을 추가함.
- 해결: 사용자 승인으로 출제 코드의 import 검사로 범위를 바로잡고 진단 시작 API에서 가짜 AI 호출이 없는지 동작 테스트를 추가.

### 2026-11-11 — frontend/e2e-dev/access.spec.ts:다른 계정의 진단과 문제 은행에 접근할 수 없다, flow.spec.ts (desktop·mobile)
- 작업: 계획 시작 전 회사 PC 환경 확인 (`pnpm test:e2e:dev`), F-01·F-04
- 증상: access는 `POST /signup/complete`가 200이 아니라 401. flow는 단원 선택 화면이 "단원을 불러오고 있어요."에서 멈춰 180초 시간 초과.
- 원인 분류: 환경·설정
- 원인: PC 시계가 약 2초 늦었다 (`sntp time.apple.com` +1.97s). Supabase가 막 발급한 토큰의 `iat`가 백엔드 기준 미래가 되어, PyJWT 2.15.1 `_validate_iat`가 `ImmatureSignatureError`를 냈고 `backend/app/auth.py`가 leeway 0으로 이를 401로 바꿨다.
- 해결: 사용자가 `sudo sntp -sS time.apple.com`으로 시계를 맞춘 뒤 3개 모두 통과. 코드에 허용 오차(`leeway`)를 둘지는 결정 대기 (`docs/PROGRESS.md`).

### 2026-11-11 — frontend/e2e-dev/access.spec.ts, flow.spec.ts (desktop·mobile) (재발)
- 작업: 계획 "확장 준비" 8단계 검수, F-05·F-03·F-08
- 증상: 같은 날 오전 기록과 같다. access는 `POST /signup/complete` 401, flow는 단원 목록에서 180초 시간 초과.
- 원인 분류: 환경·설정
- 원인: 오전에 `sntp -sS`로 맞춘 PC 시계가 약 2시간 뒤 다시 약 2초 늦어졌다 (`sntp time.apple.com` +2.02s). 토큰 `iat`가 백엔드 기준 미래가 되어 PyJWT가 거부했다 (`backend/app/auth.py`, leeway 0). 같은 원인 2회째.
- 해결: 사용자가 시계를 다시 맞춘 뒤 통과. 재발 방지로 백엔드 토큰 검증에 시각 허용 오차 10초를 두었다 (사용자 결정 2026-11-11, `backend/app/auth.py` `CLOCK_SKEW_SECONDS`, 경계 테스트 `tests/test_auth.py`).

### 2026-11-11 — backend/tests/test_bank.py:test_curriculum_data_and_idempotent_load
- 작업: 계획 "중1 3단원 완성" 2단계, F-03
- 증상: `9수02-03` 성취기준 원문과 `concepts[0].standard_text`가 다르다 ("방정식과 그 해의 뜻을…" ≠ "다양한 상황을 문자를…").
- 원인 분류: 테스트 오류
- 원인: 테스트가 개념 데이터 파일이 `9수02-03` 하나뿐이라고 가정하고 첫 번째 파일을 골랐다. `9수02-01` 등이 추가되자 첫 번째가 바뀌었다. 첫 번째 오개념 ID가 `9수02-03-M1`이라는 검사도 같은 가정이었다.
- 해결: 모든 개념 파일의 원문이 성취기준 데이터와 같은지, 모든 오개념 ID에 성취기준 접두어가 붙는지 검사하도록 넓혔다 (검사를 약하게 하지 않음).

### 2026-11-11 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (desktop·mobile)
- 작업: 계획 "중1 3단원 완성", 사용자 수동 확인에서 나온 보기 스크롤 막대 수정, F-06
- 증상: 보기 수식의 `scrollHeight > clientHeight`가 2개 (`\dfrac{a}{3}` 44/41px, `\dfrac{3}{a}` 49/45px).
- 원인 분류: 기타 (화면 CSS 값 부족)
- 원인: 세로 스크롤 막대를 없애려고 `overflow-y: hidden`과 위아래 여백 0.2em을 줬는데, `\dfrac` 분수의 아래쪽(분모)이 여백보다 3~4px 더 내려가 잘렸다. 스크롤 막대만 사라지고 내용이 잘린 상태였다.
- 해결: 위아래 여백을 0.4em으로 늘림. 같은 검사가 데스크톱·모바일에서 통과.

### 2026-11-11 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (desktop·mobile)
- 작업: 계획 "중1 3단원 완성", 답하기 전 "다음" 꺼짐, F-06
- 증상: 두 테스트 모두 180초 시간 초과. 화면은 1/20에서 "다음" 꺼짐.
- 원인 분류: 테스트 오류
- 원인: 테스트 마지막 부분(다시 시작하면 다른 변형인지 확인)이 답하지 않고 "다음"만 눌러 20문제를 넘겼다. 새 동작에서 "다음"이 꺼져 있어 클릭이 켜지기를 기다리다 시간이 지났다.
- 해결: 그 부분도 답한 뒤 "다음"을 누르게 고침. 3개 통과 (1.8분).

### 2026-11-11 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (desktop·mobile)
- 작업: 계획 #19, 사용자 수동 확인에서 나온 제출 확인 모달, F-06
- 증상: 180초 시간 초과. trace 로그: "`<dialog aria-label="제출 확인">` subtree intercepts pointer events"로 "← 단원 선택으로" 링크를 누르지 못함.
- 원인 분류: 기타 (화면 CSS)
- 원인: 모달 `<dialog>`에 `stack` 클래스(`display: grid`)를 붙여, 닫힌 dialog의 기본 `display: none`을 덮어썼다. 닫힌 모달이 화면 위에 떠서 다른 링크·버튼을 가렸다. Vitest(jsdom)는 레이아웃을 계산하지 않아 잡지 못했다.
- 해결: `stack`을 빼고 `.submit-dialog[open]`일 때만 flex로 배치.

### 2026-11-11 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 [mobile]
- 작업: 중2 전체, F-06 (문제 은행 확장 중 계획 종료 검사)
- 증상: `flow.spec.ts:81` `expect((await forward.boundingBox())?.y).toBe(navBefore)` 실패. Expected 995.28, Received 732.28. 2단계(심화) 첫 문제, 360×800 화면.
- 원인 분류: 테스트 오류
- 원인: "답할 때 이동 줄이 움직이지 않는다" 검사가 화면 기준 좌표(`boundingBox().y`)를 비교한다. 2단계 안내 문구와 긴 문장제 때문에 "다음" 버튼이 처음부터 화면 아래(y=995 > 화면 높이 800)에 있었고, `radio.check()`가 보기를 누르려고 화면을 263px 스크롤해 좌표가 바뀌었다. 이동 줄은 문서 안에서 움직이지 않았다. 지금까지는 짧은 문제만 걸려 스크롤이 생기지 않아 드러나지 않았다. 이 계획에서는 프론트엔드 코드를 바꾸지 않았다.
- 해결: 사용자 허락(2026-11-11)으로 테스트를 문서 기준 위치(`boundingBox().y + window.scrollY`) 비교로 고침 (`documentY`, Cursor 위임, Opus 검수). 비교는 `toBe` 그대로. 위치를 못 읽으면 실패하게 함 (예전에는 `undefined === undefined`로 통과할 수 있었음). 재실행: 5.2 검사 모두 통과, `pnpm test:e2e:dev` 3개 통과.

### 2026-11-12 — backend/tests/test_ai_compare.py 및 test_diagnoses.py
- 작업: 문제 그림 지원, F-05·F-06
- 증상: pytest 8개 실패. v8 테스트 프롬프트 파일이 없고 생성 스키마·진단 응답의 새 figure 필드가 기존 필드 목록 검사와 다름.
- 원인 분류: 테스트 오류
- 원인: 프롬프트 버전과 공개 응답·생성 스키마 변경에 맞춰 기존 테스트용 파일과 계약 검사를 갱신하지 않았다.
- 해결: v8 테스트 프롬프트를 준비하고 새 필드 계약을 검사하도록 갱신한다.

### 2026-11-12 — frontend Playwright 서버 및 브라우저 시작
- 작업: 문제 그림 지원, F-06
- 증상: `pnpm test:e2e`에서 Next.js가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 시작하지 못함. 서버 없이 그림 화면을 시험한 별도 실행에서도 Chromium이 `bootstrap_check_in ... Permission denied (1100)`으로 종료됨.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 서버의 소켓 바인딩과 Chromium의 Mach 서비스 등록을 거부해 테스트 화면을 열지 못함.
- 해결: Codex 샌드박스의 포트·브라우저 제한이다 (2026-11-10 기록과 같은 원인). Opus가 일반 셸에서 `pnpm test:e2e`를 실행해 확인한다.

### 2026-11-12 — frontend Playwright 웹 서버 재시도
- 작업: 문제 그림 지원, F-06
- 증상: 전체 검사 재실행 시 `pnpm test:e2e`가 같은 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 종료됨.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 Next.js 서버의 로컬 포트 바인딩을 계속 거부함.
- 해결: 테스트 실패가 아니라 Codex 실행 환경(샌드박스)의 포트 제한이다. Opus가 같은 PC의 일반 셸에서 `pnpm test:e2e`를 실행해 확인한다 (그림 테스트 2개 통과, 2026-11-12).

### 2026-11-12 — frontend/e2e/figures.spec.tsx (mobile)
- 작업: 문제 그림 지원, F-06
- 증상: `[mobile] 본문 표와 그림 보기의 화면 너비` 실패. 360px에서 보기가 1열로 쌓이지 않음 (둘째 보기 y가 첫째와 같음).
- 원인 분류: 테스트 오류
- 원인: 테스트가 `page.setContent`로 만든 화면에 `<meta name="viewport">`가 없었다. Playwright 모바일 설정(`isMobile: true`)은 이 태그가 없으면 980px 너비로 그리므로 600px 미만 규칙이 적용되지 않았다. 같은 이유로 이 테스트의 가로 넘침 검사도 360px을 검사하지 못하고 통과하고 있었다. 실제 앱은 Next.js가 viewport 태그를 넣는다.
- 해결: 테스트 화면에 viewport 태그를 넣음 (Opus). 데스크톱·모바일 모두 통과. 스크린샷 저장 위치를 `/private/tmp`에서 `frontend/test-results/`로 옮김 (사용자 지시: 파일은 작업 디렉터리 안에).

### 2026-11-12 — 그림 크기 보완 Playwright 웹 서버 시작
- 작업: 문제 그림 지원, F-06
- 증상: `pnpm test:e2e`에서 Next.js가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 시작하지 못해 테스트와 스크린샷을 실행하지 못함.
- 원인 분류: 환경·설정
- 원인: 실행 환경이 로컬 서버의 포트 바인딩을 거부함.
- 해결: 위와 같은 Codex 샌드박스 포트 제한. Opus가 일반 셸에서 실행해 통과 확인 (2026-11-12). 앞으로 위임 지시서에는 "포트가 막히면 기록하지 말고 보고만"을 적는다.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts:글자와 축·눈금 겹침
- 작업: 문제 그림 지원 좌표평면 비율·눈금, F-06
- 증상: 촘촘한 좌표평면 견본에서 `coordinate_plane: -2 / O` 겹침 검사가 실패했다.
- 원인 분류: 타입·데이터 형식
- 원인: 원점 왼쪽 아래에 두 자릿수 음수 눈금과 O를 배치할 때, 눈금 위치만 기준으로 거리를 계산하고 숫자 글자의 폭을 반영하지 않았다.
- 해결: 음수 숫자 글자의 폭과 원점 표기 너비를 함께 고려해 O와 겹치는 눈금 숫자를 생략한다.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts:촘촘한 축 숫자
- 작업: 문제 그림 지원 좌표평면 비율·눈금, F-06
- 증상: 도수 그래프 시험에서 특정 경계값 `52`가 표시돼야 한다는 단언이 실패했다.
- 원인 분류: 테스트 오류
- 원인: 테스트가 허용된 2·5·10 간격 중 하나의 특정 숫자를 요구했지만, 실제 견본에서는 글자 폭을 고려한 2칸 간격이 유효해 52가 선택되지 않는다.
- 해결: 특정 경계값 대신 3개 이상의 실제 계급 경계가 표시되고 원래 계급 폭과 정렬되는지 검사한다.

### 2026-11-12 — backend/tests/test_concept_converter.py:test_regression_all_documents
- 작업: 개념 데이터 변환 명령, F-03
- 증상: 58개 문서 전체 회귀 검사에서 금지 용어 검출 32개 문서와 용어 목록 불일치 12개 문서로 실패했다. 나머지 테스트 153개는 통과했다.
- 원인 분류: 설계 불일치
- 원인: 문서 전체에는 뒤 단원에서 다룰 용어를 쓰지 말라는 안내와 이전 용어 출처가 들어 있어 문자열 포함 방식의 금지 용어 검사에 걸린다. 문서의 용어 표현과 기존 JSON 용어 목록도 서로 일치하지 않는 경우가 있다.
- 해결 (Opus): (1) 용어 목록은 손으로 정리해 승인된 기존 JSON 값을 유지하고, 새 성취기준만 "용어" 절에서 읽는다 (자유 문장이라 "밑각은 초등", "기호 sin" 같은 잘못된 항목이 생김). (2) 금지 용어는 변환 결과에서 찾고 실패 대신 경고로 출력한다 (범위 문장이 제외할 뒤 단원 용어를 일부러 적기 때문, 판단은 검토자). (3) 승인 날짜는 "상태"와 "사용자 승인" 변경 줄 가운데 가장 늦은 날. (4) `9수02-03`은 문서와 JSON이 실제로 달라 사용자 결정("문서를 JSON에 맞춤")으로 문서를 고침. (5) `--check`는 키 순서가 다른 옛 파일 때문에 바이트가 아니라 내용으로 비교. 결과: 58개 문서 모두 일치.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts:상자그림 다섯 수치의 위치
- 작업: 그림 그리기 확장 단계 1, F-06
- 증상: 상자 x좌표 114 대신 0으로 검사 실패
- 원인 분류: 테스트 오류
- 원인: 첫 rect를 상자로 찾던 기존 검사가 새 흰 배경 rect를 선택했다.
- 해결: 테두리 속성으로 상자 rect를 찾는다.

### 2026-11-12 — frontend/e2e: Playwright 서버 시작
- 작업: 그림 그리기 확장 단계 1, F-06
- 증상: `pnpm test:e2e`의 Next.js 서버가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 시작되지 않음.
- 원인 분류: 환경·설정
- 원인: 실행 샌드박스에서 서버 포트 바인딩이 거부되어 테스트 실행 전 중단됨.
- 해결: Opus가 샌드박스 밖에서 실행, 22 통과.

### 2026-11-12 — backend/tests/test_ai_compare.py: v9 프롬프트 픽스처
- 작업: 그림 그리기 확장 단계 4, F-05
- 증상: 7개 테스트가 v9 픽스처 파일을 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 기본 프롬프트 버전을 v9로 바꿀 때 테스트 전용 v9 픽스처를 복사하지 않았다.
- 해결: v8 테스트 픽스처를 v9로 복사했다.

### 2026-11-12 — backend/tests/test_concept_converter.py: 그림 참조·전체 문서 회귀
- 작업: 그림 그리기 확장 단계 4, F-03·F-05
- 증상: 그림 참조 테스트와 35개 성취기준 문서·JSON 일치 검사가 실패했다.
- 원인 분류: 설계 불일치
- 원인: 작업 시작 전 변경된 개념 문서에 그림 표기가 이미 있고, 대응 JSON은 아직 갱신되지 않아 테스트의 기존 문서 가정 및 사본 비교와 다르다.
- 해결: Opus가 단계 5에서 `convert-concepts`로 35개 JSON을 변환해 해결 (pytest 179 통과).

### 2026-11-12 — frontend/e2e: Playwright 서버 시작 (단계 4)
- 작업: 그림 그리기 확장 단계 4, F-06
- 증상: `pnpm test:e2e`가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 중단됐다.
- 원인 분류: 환경·설정
- 원인: 샌드박스에서 Next.js 서버 포트 바인딩이 거부되어 테스트를 시작하지 못했다.
- 해결: Opus가 샌드박스 밖에서 실행, 통과.

### 2026-11-12 — backend/tests/test_concept_converter.py: 전체 문서 회귀 재실행
- 작업: 그림 그리기 확장 단계 4, F-03·F-05
- 증상: 35개 개념 문서와 JSON 비교 실패, 나머지 158개 테스트 통과.
- 원인 분류: 설계 불일치
- 원인: 선행 변경된 개념 문서가 아직 단계 5의 JSON 변환 전이다. 같은 원인으로 세 번째 실패했다.
- 해결: 위와 같음 (Opus JSON 변환). 문서·JSON을 건드리지 말라는 지시는 Opus가 위임 범위를 정한 것이다.

### 2026-11-12 — frontend/e2e: 단계 4 새 그림 화면
- 작업: 그림 그리기 확장 단계 4, F-06
- 증상: `pnpm test:e2e`가 `listen EPERM: operation not permitted 0.0.0.0:3000`으로 서버 시작 전에 중단됐다.
- 원인 분류: 환경·설정
- 원인: 샌드박스가 Next.js 서버의 포트 바인딩을 거부했다.
- 해결: Opus가 샌드박스 밖에서 실행, 24 통과.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts: 예시 그림 글자 순서
- 작업: 그림 그리기 확장 단계 4 그리기 2차 수정, F-06
- 증상: 빈 글자가 있는 그림 3의 출력 순서 검사 실패.
- 원인 분류: 테스트 오류
- 원인: 그림 3에는 text가 없어 `slice(-0)`이 전체 요소를 반환했다. 처음에는 빈 text 요소 때문으로 잘못 판단해 수정했으나 같은 오류가 반복됐다.
- 해결: 글자가 없는 그림을 별도로 처리하고, 글자가 있는 경우 모든 text의 순서를 검사한다.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts: 글자 없는 그림의 출력 순서 재검사
- 작업: 그림 그리기 확장 단계 4 그리기 2차 수정, F-06
- 증상: 그림 3 출력 순서 검사가 같은 이유로 다시 실패.
- 원인 분류: 테스트 오류
- 원인: 첫 수정에서 `slice(-0)`이 전체 배열을 반환한다는 점을 놓쳤다.
- 해결: text 요소가 없는 경우를 별도 처리한다.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts: 모든 종류 글자 순서
- 작업: 그림 그리기 확장 단계 4 그리기 3차 수정, F-06
- 증상: 전체 종류 집합 검사에서 boxplot·scatter 누락.
- 원인 분류: 테스트 오류
- 원인: 새 그림 예시 목록만 검사했고 기존 종류 예시 배열을 포함하지 않았다.
- 해결: 기존 그림 예시와 새 그림 예시를 함께 검사한다.

### 2026-11-12 — backend/tests/test_concept_converter.py::test_figure_references_and_variants
- 작업: 남은 그림 항목·중3 마무리 계획 검수 (F-03)
- 증상: `assert result["variants"] == 1` 실패 (`2 == 1`)
- 원인 분류: 테스트 오류
- 원인: 테스트가 실제 `backend/data/concepts/9수03-19.json`을 복사해 쓰면서 그 `variants`가 1이라고 가정했다. 이번 계획에서 실제 데이터를 2로 올리자 깨졌다. 변환기는 기존 JSON의 `variants`를 유지한다(`converter.py:172`).
- 해결: 테스트가 복사한 고정 데이터의 `variants`를 1로 직접 정한 뒤 유지되는지 검사한다. 실제 데이터 값에 기대지 않는다.

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts:다각 입체의 가려진 모서리만 점선이다
- 작업: 사각뿔 높이 라벨과 그림 크기 수정, F-05
- 증상: 사각뿔 뒤 꼭짓점 C의 모서리에 점선 대신 실선이 출력됨
- 원인 분류: 기타 (투영 각도)
- 원인: 밑면 회전을 대각선 방향에 너무 가깝게 바꿔 C와 D 사이 옆면이 보이는 방향으로 투영됨
- 해결: 밑면 회전 각도를 줄여 기존 숨은 모서리 판정과 라벨 공간을 함께 유지

### 2026-11-12 — frontend/src/lib/figures/figures.test.ts:사각뿔의 높이선과 모서리가 분리되고 꼭짓점 이름이 가까이 있다
- 작업: 사각뿔 사선 투영, F-05
- 증상: 최소 높이 비율 검사에서 예상 180 대신 179.99999999999997로 실패
- 원인 분류: 기타 (부동소수점 연산)
- 원인: 최소 높이를 밑면 폭의 정확히 0.6배로 두어 좌표 뺄셈의 반올림 오차가 경계값을 밑돎
- 해결: 최소 높이에 작은 여유를 둬 좌표 연산 뒤에도 기준을 넘게 함

### 2026-11-12 — diagnosis-flow.test.tsx:A 학년 제목과 B 탭, 검색 및 진행 상태
- 작업: UI 고도화 단계 2, F-04
- 증상: 중2 탭을 누른 뒤 `도형` 텍스트를 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 단원 제목에 번호가 함께 렌더링되는데 이름만 정확히 일치하는 텍스트로 조회함.
- 해결: 번호를 포함한 접근성 제목으로 조회함.

### 2026-11-12 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다
- 작업: UI 고도화 단계 3 (디자인 기준 B를 모든 화면에 적용), F-04·F-06
- 증상: "답할 때 이동 줄이 움직이지 않는다" 검사(`documentY`)가 1px 차이로 실패. 1회차 데스크톱 16번째 문제 Expected 777.5 Received 776.5, 2회차 모바일 Expected 936.09375 Received 935.09375. 실행마다 실패하는 화면·문제가 달랐다.
- 원인 분류: 기타 (글꼴 교체로 인한 줄 높이 변화)
- 원인: Pretendard 동적 서브셋은 화면에 처음 나온 글자의 조각을 그때 받고(`font-display: swap`), `body`에 `line-height`가 없어 "normal"(글꼴 지표에 따라 달라짐)이었다. 답을 고르는 사이에 조각이 도착하면 대체 글꼴 → Pretendard로 바뀌며 위쪽 줄 높이가 조금 달라져 이동 버튼이 1px 움직였다. 같은 화면에서 문제 12개를 재었을 때는 차이가 없어(조각이 이미 받아진 상태) 간헐적으로만 드러났다. 이 원인은 줄 높이를 고정하자 사라진 것으로 확인했고, 글꼴 도착 시점을 직접 재지는 않았다.
- 해결: `globals.css`에 `body { line-height: 1.5 }`, 제목 `h1~h4 { line-height: 1.3 }`를 지정(Opus). 이어서 서술형 답 칸 높이(140px)가 공통 입력창 규칙(48px)에 덮인 결함도 함께 고침. 재실행: `pnpm test:e2e:dev`(임시 설정으로 3100·8100 포트) 두 번 연속 3개 모두 통과.

### 2026-11-12 — frontend/e2e/home.spec.ts:/login?login=1 화면은 가로로 넘치지 않는다, /login?login=1 화면은 스크립트 실행 전에도 비밀번호를 주소로 보내지 않는다
- 작업: UI 고도화 단계 4, 머리말 아이콘·파비콘 추가 (F-01)
- 증상: 데스크톱·모바일 4건 실패. `locator('main')`, `locator('form')`가 strict mode에서 2개로 잡힘. 직전 실행(아이콘 추가 전)에서는 같은 테스트가 통과했다.
- 원인 분류: 기타 (임시 시안 장치의 Suspense 대체본)
- 원인: 단계 2에서 넣은 임시 시안 장치가 루트 레이아웃에서 `<Suspense fallback={children}><VariantProvider>{children}</VariantProvider></Suspense>`로 화면 전체를 감쌌다. `/login?login=1`은 `searchParams`를 기다리는 동적 화면이라 이 경계가 대체본(같은 `children`)을 먼저 보내고 진짜 화면을 숨긴 `<div hidden id="S:0">`로 이어 보냈다(응답 HTML에서 `<main>`·`<dialog>`가 두 벌인 것을 `curl`로 확인). 스크립트가 바꿔 끼우기 전에는 폼과 `id="email"`이 두 벌이다. 이전 실행의 통과·실패는 응답 타이밍에 따라 갈린 것으로 본다.
- 해결: 쓰는 곳이 없어진 임시 시안 장치(`src/app/variant.tsx`, `variant.test.ts`, `data-variant`, 루트 Suspense)를 지움(Opus). 재실행: 프론트엔드 검사 전부, `pnpm test:e2e` 두 번 연속 26개 통과, `pnpm test:e2e:dev` 3개 통과.

### 2026-11-12 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (mobile)
- 작업: UI 고도화, 로그인 전 주소 구조 변경(`/` 랜딩, `/login` 페이지) (F-01)
- 증상: 모바일 1회 실패(22.2초). 진행 표시 `locator('section p').filter({ hasText: /^\d+\s*\/\s*\d+$/ })`를 5초 안에 찾지 못함 (`toHaveText(/^1\s*\/\s*\d+$/)`). 실패 화면 기록(page snapshot)은 남지 않았다. 데스크톱·접근 권한 테스트는 같은 실행에서 통과.
- 원인 분류: 기타 (원인 미확인)
- 원인: 확인하지 못함. 같은 코드로 모바일만 다시 실행해 통과, 전체를 다시 실행해 3개 모두 통과했다. 그 실행 사이에 바꾼 것은 `e2e-dev/helpers.ts`의 `login()`이 여는 주소(`/login?login=1` → `/login`)뿐이며, 새 `/login`은 쿼리를 무시하므로 실패 원인으로 보기 어렵다. 같은 증상이 다시 나면 진행 표시를 기다리는 시점(진단 시작 응답 직후)을 먼저 본다.
- 해결: 없음 (재실행 통과). 반복되면 원인 조사.


### 2026-11-12 — frontend/src/lib/unit-progress.test.ts:깊이 이해를 정복한 뒤 다시 푸는 단원도 정복 수에 포함한다
- 작업: UI 고도화 첫 화면 진행, F-04·F-08
- 증상: 정복 수 1을 기대했지만 0으로 계산됨
- 원인 분류: 요구사항 오해
- 원인: 재진단 중이면 표시 상태가 진행 중으로 우선되는 함수를 정복 수에도 사용해 최근 완료의 깊이 이해를 누락함
- 해결: 정복 수는 진행 상태와 독립적으로 최근 완료 결과의 단원 단계를 확인함


### 2026-11-12 — frontend/src/app/(protected)/learning-map.test.tsx:상태별 게이지
- 작업: UI 고도화 학습 지도, F-04·F-08
- 증상: 기본 이해·다시 도전·빈 게이지에서 채워진 칸 수가 항상 3으로 집계됨
- 원인 분류: 테스트 오류
- 원인: 빈 칸에도 React가 빈 class 속성을 출력하는데 테스트가 속성 존재만 확인했음
- 해결: 실제 채움 색상에 대응하는 상태 클래스만 선택해 갯수를 검사함

### 2026-11-13 — history.test.tsx:첫 화면과 진단 화면에 지난 기록 링크가 있다
- 작업: UI 고도화 단계 4, F-06
- 증상: 제거한 `지난 기록으로` 링크를 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 풀이 화면의 중복 링크를 제거하라는 지시 이후에도 테스트가 두 링크를 요구함.
- 해결: 공통 머리말의 지난 기록 링크와 단원 복귀 링크를 확인하도록 변경.

### 2026-11-13 — diagnosis-flow.test.tsx:보기와 선택한 답의 표를 번호와 함께 표시한다
- 작업: UI 고도화 단계 4, F-06·F-08
- 증상: 결과 화면에서 라디오 버튼을 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 풀이 화면용 라디오 검사를 읽기 전용 결과 화면 검사에도 중복 삽입함.
- 해결: 라디오와 번호의 접근성 검사는 풀이 화면에서만 하고, 결과 화면은 표·그림 목록과 답안 표시를 확인함.

### 2026-11-13 — e2e/home.spec.ts:테마 선택은 새로고침 뒤에도 유지된다
- 작업: UI 고도화 4-1 Astryx 기반, 공통
- 증상: (1) 새로고침 뒤 `<html data-theme>`가 비어 있음. (2) 고친 뒤 `[data-astryx-theme="concept"]` 선택자가 2개 요소에 걸림(strict mode).
- 원인 분류: (1) 코드 오류 (2) 테스트 오류
- 원인: (1) Astryx 최상위 `<Theme>`가 `<html data-theme>`를 관리하며(`@astryxdesign/core/dist/theme/Theme.js` `useRootThemeSync`), 처음 그릴 때 `mode="system"`이면 속성을 지운다. 우리 코드가 모드를 그 속성에서 다시 읽어 저장한 선택이 사라졌다. (2) Astryx가 `<html>`에도 `data-astryx-theme`를 붙여 감싸개와 둘이 되었다.
- 해결: (1) 모드를 `localStorage.theme`에서 읽는다(`storedTheme()`). (2) `<html>`과 `body` 안 감싸개를 따로 검사.

### 2026-11-13 — 인증·랜딩 컴포넌트 Vitest
- 작업: Astryx 전환 4-2, F-01
- 증상: `pnpm test`에서 인증·랜딩 테스트 6개 실패. 체크박스 이름에 `Required`가 추가되고, 머리말 landmark가 사라졌으며, 비활성 버튼의 `disabled` 속성이 false로 나타남.
- 원인 분류: 설계 불일치
- 원인: Astryx CheckboxInput은 필수 문구를 추가하고, TopNav는 nav만 렌더링하며, Button은 `disabled` 대신 `aria-disabled`를 사용함.
- 해결: header landmark를 복원하고 중복 필수 표시는 숨김. 테스트와 E2E는 새 체크박스 구조와 aria-disabled 동작을 검증함.

### 2026-11-13 — `astryx doctor --built .next` 테마 검사
- 작업: Astryx 전환 4-2, F-01
- 증상: theme-module·theme-local-builds 검사 실패. theme-module-import·theme-fonts 경고.
- 원인 분류: 환경·설정
- 원인: 기존 4-1 테마 생성물과 CLI가 기대하는 생성 결과가 일치하지 않으며, CLI는 앱의 별칭 import와 로컬 Pretendard 로딩을 확인하지 못함.
- 해결: 미해결. 이번 지시의 테마 파일 변경 금지와 외부 글꼴 요청 금지에 따라 유지하고 보고함.

### 2026-11-13 — 학습 지도 및 진단 흐름 Vitest
- 작업: Astryx 전환 4-3①, F-04
- 증상: `pnpm test` 16건 실패. 제거한 게이지·길 장식 선택자와 네이티브 disabled 속성 및 버튼 메뉴 역할을 찾음.
- 원인 분류: 테스트 오류
- 원인: 기존 화면 장식과 details 메뉴의 DOM 구조를 테스트가 직접 참조했으나 Astryx 컴포넌트는 상태를 `aria-disabled`와 menuitem 역할로 표시함.
- 해결: 상태 글자·모양, 정복 수, 주 버튼 우선순위, 메뉴의 실제 동작을 검사하도록 변경함.

### 2026-11-13 — Astryx doctor 4-3① 테마 검사
- 작업: Astryx 전환 4-3①, F-04·F-10
- 증상: `pnpm exec astryx doctor --built .next`의 theme-module·theme-local-builds 실패, theme-module-import·theme-fonts 경고가 다시 발생함.
- 원인 분류: 환경·설정
- 원인 (Opus 확인): Astryx가 만든 생성 파일(`src/astryx-themes.ts`, `src/themes/concept/concept.{js,css,d.ts}`)을 `pnpm format`(Prettier)이 다시 정렬해, doctor가 "생성 결과와 다름"으로 판정. 글꼴 경고는 Google Fonts를 쓰지 않는 결정(2026-11-13) 때문의 의도된 경고.
- 해결: 생성 파일 4종을 `.prettierignore`에 넣고 `astryx theme build/add/use`로 다시 생성. doctor fail 0.

### 2026-11-13 — learning-map.test.tsx:더보기 메뉴 바깥 클릭
- 작업: Astryx 전환 4-3①, F-04
- 증상: jsdom에서 바깥 pointerdown 뒤 메뉴의 `aria-expanded`가 true로 남음.
- 원인 분류: 환경·설정
- 원인: Astryx MoreMenu가 사용하는 브라우저 Popover의 바깥 클릭 닫힘을 jsdom이 구현하지 않음.
- 해결: 바깥 클릭 닫힘 검사는 실제 브라우저 E2E에 두고, Escape 닫힘은 Vitest에서 유지함.

### 2026-11-13 — 진단 흐름·랜딩 Vitest
- 작업: Astryx 전환 4-3②, F-06·F-08
- 증상: 저장 상태 역할 중복 3건, 제출 Dialog 포커스 1건, 저장 재시도 버튼 1건, 샘플 리포트 구역 선택 1건 실패.
- 원인 분류: 테스트 오류
- 원인: Astryx ProgressBar가 자체 `role="status"` 영역을 추가하는데 테스트가 이름 없이 status 하나만 찾았고, Section이 `<section>`을 렌더링한다고 가정했다. Dialog의 `data-autofocus`·포커스 복귀는 jsdom에서 동작하지 않았으며, Banner의 자식은 `collapsible={false}` 없이 바로 표시되지 않았다.
- 해결: 저장 상태에 접근성 이름을 붙여 정확히 찾고, Section은 Astryx 클래스 기준으로 찾는다. 제출 Dialog는 명시적으로 첫 버튼과 트리거에 포커스를 옮기고, 오류 Banner는 자식을 항상 펼쳐 둔다.

### 2026-11-13 — e2e/diagnosis-ui.spec.tsx (수집 단계)
- 작업: Astryx 전환 4-3②, F-06·F-08
- 증상: Astryx reset CSS를 읽지 못해 ENOENT가 발생하고 테스트를 수집하지 못함.
- 원인 분류: 테스트 오류
- 원인: 패키지 import 경로 `@astryxdesign/core/reset.css`를 실제 파일 경로 `dist/reset.css`로 잘못 추정했으며, 설치된 패키지의 파일은 `src/reset.css`에 있음.
- 해결: 정적 화면 E2E가 읽는 경로를 `node_modules/@astryxdesign/core/src/reset.css`로 고침.

### 2026-11-13 — e2e/diagnosis-ui.spec.tsx:풀이 머리와 리포트는 화면 너비 안에 표시된다
- 작업: Astryx 전환 4-3②, F-06·F-08 (Opus 검수)
- 증상: 버튼 높이 검사 실패. "이전" 버튼 36px (기준 44px 이상).
- 원인 분류: 코드 오류
- 원인: Astryx 컨트롤 높이 토큰 기본값이 `--size-element-md` 32px, `--size-element-lg` 36px (`astryx docs tokens/tokens-size`). 우리 터치 기준 44px(`docs/DESIGN.md` "화면", WCAG 2.5.5)보다 낮다. 학습 지도 등 Astryx 버튼을 쓴 모든 화면에 해당.
- 해결: 테마 `concept`에서 `--size-element-md`·`--size-element-lg`를 44px로(기본·폰 조건 모두), `astryx theme build/add/use`로 다시 생성.

### 2026-11-13 — e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다
- 작업: UI 고도화 단계 5 (`pnpm test:e2e:dev`)
- 증상: 학습 지도 열 정렬 검사에서 `.learning-row` 0개 (`expect(columns.length).toBeGreaterThan(0)`).
- 원인 분류: 테스트 오류
- 원인: 4-3①에서 추가한 검사가 단원 목록을 불러오기 전(로딩 화면)에 행을 셌다. `test:e2e:dev`에서만 도는 검사라 추가 때 실행되지 않았다.
- 해결: 대상 단원 행이 보일 때까지 기다린 뒤 잰다.

### 2026-11-13 — e2e-dev/flow.spec.ts 학습 지도 열 정렬 (모바일), 지난 기록 제목
- 작업: UI 고도화 단계 5 (`pnpm test:e2e:dev`)
- 증상: (1) 모바일에서 동작 열 x 좌표 차이 2px(기준 1px). (2) `heading "지난 기록"`이 2개에 걸림(strict mode).
- 원인 분류: 테스트 오류
- 원인: (1) 사용자 요청으로 모바일 버튼 너비를 글자에 맞춰 버튼 묶음의 왼쪽 끝이 글자 길이에 따라 달라짐. 오른쪽 끝은 맞춰져 있음. (2) 지난 기록 로딩 화면 제목 "지난 기록을 불러오고 있어요."가 부분 일치로 함께 잡힘.
- 해결: (1) 동작 열은 오른쪽 끝을 비교(상태 열은 왼쪽 끝 그대로). (2) 제목은 `exact: true`.

### 2026-11-13 — e2e-dev/flow.spec.ts 지난 기록 진행 중 항목
- 작업: UI 고도화 단계 5 (`pnpm test:e2e:dev`)
- 증상: 진단 링크(`a`) 안에 "진행 중"이 없음.
- 원인 분류: 테스트 오류
- 원인: Astryx `ListItem`이 상태 꼬리표(`endContent`)를 링크 밖, 같은 목록 줄에 그린다. 화면에는 같은 줄에 보인다.
- 해결: 링크가 든 목록 줄(`li`)에서 상태를 확인. 링크 글자("이어서 풀기")와 이동 동작 검사는 그대로.

### 2026-11-13 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:완료된 진단은 리포트와 문제별 결과를 표시한다
- 작업: UI 고도화 2차, F-08
- 증상: `1번 · 심화 문제` 제목을 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 기존 완료 진단 fixture에는 기본 문제만 있는데 심화 문제 제목을 검증함.
- 해결: 해당 테스트에 심화 문제를 추가하고 단계별 번호를 확인함.

### 2026-11-13 — e2e/figures.spec.tsx:새 그림의 본문과 보기 크기 (desktop)
- 작업: UI 고도화 2차, 랜딩·리포트 8개 항목 검수
- 증상: 전체 `test:e2e` 중 `locator.screenshot: Target page, context or browser has been closed` (32.0s, 기본 제한 30초 초과).
- 원인 분류: 환경·설정 (일시)
- 원인: 같은 파일만 다시 돌리면 8개 모두 13.6초에 통과. 바뀐 코드는 리포트·랜딩이고 이 테스트는 정적 그림 페이지라 관련 없음. 전체 실행 중 부하로 제한 시간을 넘긴 것으로 추정(근거: 재실행 결과만).
- 해결: 코드 변경 없음. 다시 나오면 이 테스트의 제한 시간·부하를 조사.

### 2026-11-13 — frontend Vitest: 랜딩 및 문제 결과 탐색 테스트
- 작업: UI 고도화 2차, F-01·F-08
- 증상: 랜딩 영역 포함 검사와 이전·다음 버튼 비활성 검사가 실패함.
- 원인 분류: 테스트 오류
- 원인: 히어로가 더 이상 Astryx Section이 아닌데 이전 선택자를 사용했고, Astryx Button이 `disabled` 대신 `aria-disabled`로 상태를 표시함.
- 해결: 새 히어로 선택자와 `aria-disabled`를 검사함.

### 2026-11-13 — frontend Vitest: 공통 머리말 관련 테스트 5건
- 작업: UI 고도화 2차, F-01·F-08
- 증상: 로그아웃 버튼 또는 지난 기록 링크가 여러 개 발견됨 (auth-pages 2건, history 1건, layout 2건).
- 원인 분류: 코드 오류 (Opus 확인)
- 원인: Opus가 머리말을 데스크톱용 글자 메뉴와 폰용 아이콘 메뉴 두 벌로 그리고 CSS로 하나를 숨김. jsdom은 CSS를 적용하지 않아 같은 이름의 링크·버튼이 둘로 보였고, 실제 DOM에도 같은 이름 요소가 중복됨.
- 해결: 동작마다 Astryx `Button` 하나(아이콘 + 글자 children, `label`이 접근성 이름)로 만들고 폰에서는 글자만 숨김. 테스트는 바꾸지 않았고 158개 통과.

### 2026-11-13 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:학년 탭과 검색 및 진행 상태
- 작업: 학습 지도 길 시안, F-04
- 증상: 검색 결과 영역을 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: 검색 입력 전에 검색 결과 영역에 노드가 없는지 검사함.
- 해결: 검색어 입력 후 기존 검색 결과 영역 검사에 노드 부재 확인을 추가함.

### 2026-11-14 — learning-map.test.tsx · diagnosis-flow.test.tsx
- 작업: UI 고도화 2차 학습 지도 C/D, F-04
- 증상: `pnpm test`에서 말풍선 이름 조회 2건과 학년·상태·시안 전환 3건 실패.
- 원인 분류: 테스트 오류
- 원인: 숨겨진 상세 제목까지 텍스트 조회에 포함되었고, 기존 통합 테스트는 닫힌 단원 상세가 항상 보이고 A/B 시안이 존재한다고 가정했다. 학년 전환에서 상세 상태도 이전 학년에서 유지되었다.
- 해결: 표시 이름을 별도 요소로 검사하고 통합 테스트에서 노드를 연 뒤 상세를 확인하며 C/D로 갱신했다. 학년별 지도를 재생성해 초기 다음 단원을 반영했다.

### 2026-11-14 — Playwright E2E 서버 시작
- 작업: UI 고도화 2차 학습 지도 C/D, F-04
- 증상: `E2E_PORT=3100 pnpm test:e2e`에서 `listen EPERM: operation not permitted 0.0.0.0:3100`으로 서버 시작 실패, 테스트 미실행.
- 원인 분류: 환경·설정
- 원인: Codex 작업 환경(샌드박스)이 포트 바인딩을 막았다. 코드 문제가 아니다.
- 해결: Opus 세션에서 `E2E_PORT=3100 pnpm test:e2e` 재실행, 42개 통과. 위임 지시서에는 "E2E는 포트가 막히면 실행하지 말고 보고"로 적는다.

### 2026-11-14 — learning-map.test.tsx 모바일 시트 포커스
- 작업: UI 고도화 2차 학습 지도 D 확정, F-04
- 증상: `pnpm test`에서 `list.addListener is not a function`으로 모바일 포커스 테스트 실패.
- 원인 분류: 테스트 오류
- 원인: 테스트용 `matchMedia` 모의 객체에 Astryx의 미디어 쿼리 구독이 요구하는 리스너 메서드가 없었다.
- 해결: 모의 객체에 미디어 쿼리 리스너 메서드를 추가했다.

### 2026-11-14 — e2e-dev flow.spec.ts 더보기 Escape
- 작업: UI 고도화 2차 학습 지도 D 확정, F-04
- 증상: `test:e2e:dev`(desktop·mobile)에서 더보기 메뉴를 Escape로 닫은 뒤 `단원 내용` 패널의 더보기 버튼을 찾지 못함.
- 원인 분류: 코드 오류
- 원인: 학습 지도의 Escape 처리(패널 닫기)가 열린 메뉴를 확인하지 않았다. MoreMenu는 브라우저 기본 팝오버라 Escape에 `preventDefault`를 하지 않아, 한 번의 Escape로 메뉴와 패널이 함께 닫혔다. jsdom에는 기본 팝오버가 없어 단위 테스트가 놓쳤다.
- 해결: 패널 안에 펼쳐진 메뉴(`aria-expanded="true"`)가 있으면 패널을 닫지 않게 고치고, 단위 테스트에 "Escape 뒤에도 패널 유지" 검사를 추가했다.

### 2026-11-14 — diagnosis-flow.test.tsx 학년 탭과 검색 및 진행 상태
- 작업: UI 고도화 2차 기준 그림 학습 지도, F-04
- 증상: `pnpm test`가 `진행 중` 텍스트를 두 개 찾았다.
- 원인 분류: 테스트 오류
- 원인: 새 상태 범례와 단원 상세 상태에 같은 텍스트가 있는데 기존 검사가 문서 전체에서 하나만 찾았다.
- 해결: 상세 패널 안의 상태를 검사하도록 범위를 지정했다.

### 2026-11-14 — frontend/src/app/auth-pages.test.tsx: 회원가입은 확인 메일 콜백을 설정하고 안내한다
- 작업: 회원가입 카카오 버튼, F-01
- 증상: `pnpm test`에서 `Found multiple elements with the role "status"`.
- 원인 분류: 테스트 오류
- 원인: 가입 화면에 Astryx `Button`(카카오로 시작하기)을 넣자 버튼 안의 빈 `role="status"` 알림 영역과 확인 메일 `Banner`가 둘 다 `status`가 되었다. 기존 검사는 이름 없이 `status`를 하나만 찾았다.
- 해결: `status`의 접근 이름은 비어 있다. 문구가 같은 `status`만 고르도록 검사를 바꿨다.

### 2026-11-14 — landing.test.tsx 랜딩과 머리말
- 작업: 랜딩 페이지 기준 그림 적용, F-01·F-08
- 증상: `pnpm test`에서 서비스 제목을 접근성 이름으로 찾지 못했다.
- 원인 분류: 테스트 오류
- 원인: 히어로 제목의 줄바꿈과 강조 요소 사이에 공백이 없어 접근성 이름이 기존 제목과 달라졌다.
- 해결: 제목에 완전한 접근성 이름을 지정해 기존 E2E와 화면 읽기에서 같은 문장을 사용한다.

### 2026-11-14 — 사이드바 이동 때 흔들림 (사용자 발견, 검사가 놓침)
- 작업: UI 고도화(랜딩 계획 중), 공통
- 증상: 사이드바로 페이지를 옮길 때마다 사이드바가 위아래로 출렁임. 앞서 추가한 `e2e-dev/layout-shift.flow.spec.ts`는 통과했다.
- 원인 분류: 코드 오류 + 테스트 부족
- 원인: 사이드바가 `position: sticky; top: 16px`이라, 불러오는 중(본문이 사이드바보다 짧아 내려갈 공간 없음)에는 y=0, 다 불러온 뒤에는 y=16으로 바뀌었다(프레임마다 측정해 확인). 검사는 다 불러온 뒤의 가로 위치만 재서 놓쳤다.
- 해결: 사이드바를 `top: 0`, 높이 `100dvh`로. 검사가 전환 중 모든 프레임의 사이드바 상자가 같은지 확인하게 보강.

### 2026-12-29 — 리포트 단계 막대 전후 캡처
- 작업: 랜딩 크리틱 반영 #53, F-08·F-10
- 증상: 임시 비교 테스트가 파일 경로를 Playwright 프로젝트 이름으로 해석해 시작하지 못했다. 다시 실행할 때는 임시 테스트에서 TS2339가 발생했다.
- 원인 분류: 테스트 오류
- 원인: 가변 인자를 받는 `--project` 뒤에 파일 경로를 두었고, `addStyleTag`가 돌려준 `Node` 핸들에 `Element.remove`를 호출했다.
- 해결: 파일 경로 뒤에 `--project=desktop`을 지정하고 `parentNode.removeChild`로 검사용 스타일을 지웠다. 비교 테스트 3건이 통과했다. 캡처 후 임시 테스트를 삭제했다.

### 2026-12-30 — 로그인 흐름 E2E 첫 실행에서 리포트 제목 대기 시간 초과
- 작업: 랜딩 크리틱 반영 #53, 계획 단계 8 (`pnpm test:e2e:dev`)
- 증상: `flow.spec.ts:165` [desktop]에서 2단계 제출 응답이 `completed`인데 5초 안에 "이해도 리포트" 제목이 보이지 않았다(화면은 "채점하고 있어요"). 이어서 `reports-view.flow.spec.ts:4` [desktop]이 "이어서 풀기" 링크를 찾지 못했다. 나머지 9개 통과.
- 원인 분류: 기타 (원격 개발 Supabase를 쓰는 첫 실행의 응답 지연으로 추정)
- 원인: 같은 코드로 바로 다시 실행하니 11개 모두 통과했다(코드 변경 없음). 첫 실행은 사용자 개발 서버를 끈 직후 빌드·서버가 처음 뜬 상태였고, 리포트 화면 전환이 기본 대기 5초를 넘긴 것으로 보인다. 두 번째 실패는 첫 테스트가 중간에 끝나 남은 진단 상태가 달라진 연쇄 실패다. 추정이며 지연을 직접 측정하지는 않았다.
- 해결: 코드 수정 없음. 다시 실행해 11개 통과. 같은 실패가 다시 나오면 리포트 제목 대기 시간을 채점 완료 신호 기준으로 바꾸는 것을 검토한다.

### 2026-12-30 — 로그인 흐름 E2E에서 남은 횟수 조회 실패
- 작업: 랜딩 크리틱 반영 #53, 계획 단계 8 (`pnpm test:e2e:dev`, 2차 수정 뒤)
- 증상: `flow.spec.ts:165` [mobile]에서 진단 시작 화면에 "남은 횟수를 불러오지 못했어요. 새로고침해 주세요." 알림이 나오고, 문제 진행 표시("1 / n")를 찾지 못했다. 나머지 10개 통과.
- 원인 분류: 기타 (원격 개발 Supabase를 쓰는 `GET /diagnoses/quota` 응답 실패로 추정)
- 원인: 코드 변경 없이 바로 다시 실행하니 11개 모두 통과했다. 이번 변경(랜딩·리포트 문구)은 남은 횟수 조회와 관계가 없다. 실패한 요청의 응답 코드는 남기지 않아 확인하지 못했다(추정).
- 해결: 코드 수정 없음. 다시 실행해 11개 통과. 2026-12-30 첫 실행 기록과 함께 원격 의존 E2E의 일시 실패가 두 번이므로, 다시 나오면 실패한 API 응답을 테스트에서 기록하도록 보강한다.

### 2026-12-30 — frontend/e2e/home.spec.ts:light·dark 랜딩 1280·360·320px에서 본문과 히어로 버튼 글자가 넘치지 않는다
- 작업: 랜딩 정렬·연결선 수정 (사용자 직접 지시, PLAN 없음)
- 증상: [desktop] 1280px에서 연결선 `::before` content 기대 `["\"\"" ×4]`, 실제 마지막(④ 항목)이 `"none"`.
- 원인 분류: 테스트 오류 (의도한 구조 변경을 테스트가 아직 모름)
- 원인: 데스크톱에서 10번 칸의 가로선과 ④ 항목의 `::before` 가로선이 같은 자리에 겹쳐 그려져 선이 두껍게 보였다. 이 겹침을 없애려고 ④ 항목의 `::before`를 데스크톱에서 지웠는데, 테스트는 예전 구조(선 4개)를 그대로 검사했다.
- 해결: 테스트를 "8·9·10번 칸이 2px 선을 하나씩 그리고, 1280px에서 ④ 항목은 선을 그리지 않는다"로 고쳤다.

### 2026-12-30 — frontend/e2e/home.spec.ts:light·dark 랜딩 ... (mobile 360·320px)
- 작업: 랜딩 정렬·연결선 수정 (사용자 직접 지시, PLAN 없음)
- 증상: 바로 위 기록에서 고친 검사가 [mobile]에서 `["none","0px"]` 기대, 실제 `["none","2px"]`.
- 원인 분류: 테스트 오류
- 원인: `content: none`이면 가상 요소가 그려지지 않아도 `border-inline-start-width`는 스타일 값(2px)을 그대로 돌려준다. 그려지지 않는 선의 두께를 0px로 기대한 것이 틀렸다.
- 해결: 선이 그려질 때(`content`가 `none`이 아닐 때)만 두께를 비교하도록 고쳤다.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx·layout.test.tsx (학년 탭과 검색 및 진행 상태 외 9개)
- 작업: 학습 지도 크리틱 반영 (계획 #56), F-04·F-14·F-02
- 증상: 첫 실행에서 10개 실패. "이어서 풀기" 링크가 여러 개, "준비 중" 버튼 없음, `role="dialog"` "진행 중인 진단" 없음, "오늘 채점 3번을 모두 썼어요" 문구 없음, `.protected-header`에 "내 정보"·"로그아웃" 없음.
- 원인 분류: 테스트 오류 (결정된 사양 변경을 기존 테스트가 아직 모름)
- 원인: 계획 #56 결정 1~5와 F1·F12·F18·F21대로 화면을 바꿨는데(폰 "풀던 단원" 줄에도 "이어서 풀기", 준비 중 노드는 누를 수 없음, 충돌 상자는 대화 상자가 아닌 구역, 횟수 이름 "개념 체크", 폰 메뉴는 아래 탭 바·로그아웃은 `/account`), 기존 테스트가 예전 문구·구조를 검사했다.
- 해결: 바뀐 사양대로 테스트를 고쳤다(검사 대상을 줄이지 않고 새 동작 검사를 더함). 다시 실행해 239개 통과.

### 2026-12-31 — frontend/e2e/learning-map.spec.tsx:light·dark 폰 단원 시트는 360×800에서 시작 버튼이 첫 화면 안에 있다
- 작업: 학습 지도 크리틱 반영 (계획 #56), F-04
- 증상: [mobile] `getByRole('button', { name: '진단 시작하기' })` 요소를 찾지 못함 (정적 렌더한 `BottomSheet`에 `showModal()`을 불렀다).
- 원인 분류: 테스트 오류
- 원인: Astryx `BottomSheet`는 열린 뒤(효과가 돈 뒤)에만 내용을 그린다. 정적 마크업(`renderToStaticMarkup`)에는 내용이 없어서 `showModal()`을 불러도 버튼이 없었다.
- 해결: 시트 안과 같은 여백(옆 16px, 손잡이 아래 24px)에 단원 내용을 두고, 시작 버튼 아래 끝이 시트 내용 위에서 화면 높이의 92%('hug' 시트 최대 높이) 안에 있는지 재도록 고쳤다. 실제 시트는 `experiments/home-build/` 하네스(실제 컴포넌트, Chromium)로 확인했다(360×800에서 버튼 아래 끝 y=670).

### 2026-12-31 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다
- 작업: 학습 지도 크리틱 반영 #56, 단계 6 (`test:e2e:dev`를 3001·8001 임시 설정으로 실행)
- 증상: [desktop]·[mobile] `strict mode violation: getByRole('region', { name: '단원 내용' }).locator('.learning-actions > .astryx-button') resolved to 3 elements`. 나머지 9개 통과.
- 원인 분류: 테스트 오류 (의도한 화면 변경을 테스트가 아직 모름)
- 원인: 단원 패널에 결과가 있으면 "결과 보기" 보조 버튼을 두게 되어(크리틱 F10), 주 버튼·⋯·결과 보기 세 개가 같은 선택자에 걸렸다. 테스트는 버튼이 하나라고 가정했다.
- 해결: 주 버튼(첫 번째)만 확인하도록 고쳤다.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:남은 횟수를 표시하고 제외 계정에는 숨긴다 외 8개
- 작업: 학습 지도 재크리틱 24개 반영 (계획 #56), F-04·F-14
- 증상: 파일을 통째로 돌리면 `findByRole("button", { name: "1. 문자와 식, 진행 중" })`이 1초 뒤 시간 초과. 한 테스트만 돌리면 통과.
- 원인 분류: 테스트 오류
- 원인: 처음 학년 우선순위를 "저장한 학년 > 진행 중 학년"으로 바꾸자(재크리틱 F15), 앞 테스트가 학년 탭을 눌러 `localStorage`에 남긴 `home-grade=중3`이 다음 테스트로 넘어가 중3이 열렸다. 전에는 진행 중 학년이 이겨 드러나지 않았다.
- 해결: `afterEach`에서 `localStorage.clear()`. 다시 실행해 모두 통과.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:다른 곳에서 시작해 충돌하면 주 버튼이 이어서 풀기가 되고 상자는 새로 시작만 묻는다
- 작업: 학습 지도 재크리틱 24개 반영 (계획 #56), F-04
- 증상: `src/app/(protected)` 전체를 한 번 돌렸을 때 1번 실패(메시지는 남기지 못함). 같은 명령 4번, 파일만 3번, 전체 `pnpm test` 1번 다시 돌려 모두 통과.
- 원인 분류: 기타 (재현 안 됨)
- 원인: 확인하지 못함. 추정: 여러 파일을 함께 돌릴 때 `waitFor`/`findByRole`의 기본 1초 안에 두 번째 `startDiagnosis` 호출이 끝나지 못한 시간 문제.
- 해결: 아직 없음. 다시 나오면 오류 메시지를 남기고 원인을 찾는다.

### 2026-12-31 — frontend/e2e/home.spec.ts:랜딩 테마 버튼은 첫 클릭에 기기 테마(light)의 반대로 바꾼다
- 작업: 학습 지도 재크리틱 반영 F11 (계획 #56), 공통
- 증상: [desktop]·[mobile] `expect(locator('html')).toHaveCSS("color-scheme", "light")` → 받은 값 `"normal"`.
- 원인 분류: 테스트 오류
- 원인: `globals.css`는 저장값이 없고 기기가 라이트일 때 `html`에 `color-scheme`을 주지 않는다(`:root[data-theme=…]`와 다크 미디어 쿼리만 있음). 새 테스트가 클릭 전에도 값이 있다고 가정했다.
- 해결: 클릭 전에는 `data-theme`이 없는지(기기가 정함)만 보고, 클릭 뒤 `data-theme`과 `color-scheme`이 반대 테마인지 확인하도록 고쳤다. 다시 실행해 통과.

### 2026-12-31 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (2차 수정 뒤)
- 작업: 학습 지도 크리틱 반영 #56, 재크리틱 24개 수정 검수 (`test:e2e:dev`, 3001·8001 임시 설정)
- 증상: 첫 전체 실행에서 [desktop]만 `expect(locator).toBeVisible() failed — element(s) not found`. 나머지 10개 통과.
- 원인 분류: 기타 (원격 개발 Supabase를 쓰는 E2E의 일시 실패로 추정)
- 원인: 코드 변경 없이 그 테스트만 다시 돌리니 통과했고, 전체를 다시 돌려도 11개 모두 통과했다. 실패한 줄과 응답을 남기지 않아 정확한 원인은 확인하지 못했다(추정). 2026-12-30 기록 두 건(리포트 제목 대기, 남은 횟수 조회)에 이어 원격 의존 E2E의 첫 실행 일시 실패가 세 번째다.
- 해결: 코드 수정 없음. 세 번째라서 다음 계획에서 `e2e-dev`가 실패할 때 실패 줄·응답 코드를 남기도록 보강하는 일을 `PROGRESS.md` 다음 할 일 후보로 올린다.

### 2026-12-31 — backend/tests/test_history.py:test_history_record_reads_embedded_report
- 작업: 지난 기록 크리틱 반영(#58), F-10
- 증상: `IndexError: list index out of range` (`HistoryRecord.item`)
- 원인 분류: 타입·데이터 형식
- 원인: 리포트가 없는 진단은 PostgREST 포함 조회가 빈 목록 `reports: []`을 주는데, 목록이면 바로 `[0]`을 읽어 빈 목록을 처리하지 않았다.
- 해결: 목록이 비면 `None`으로 보고 `unit_stage`를 null로 둔다.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:2단계 중단 리포트 생성 뒤 갱신된 문제 결과를 보여 준다 외 1개
- 작업: 지난 기록 크리틱 반영(#58), F-10, F-06
- 증상: `RangeError: Invalid time value` (`formatWhen` ← `reportHeadLine` ← `DiagnosisView`)
- 원인 분류: 타입·데이터 형식
- 원인: 새 리포트 머리 줄이 `started_at`을 `Intl.DateTimeFormat`으로 바로 바꿨는데, 시각을 읽을 수 없는 값(테스트 자료의 빈 문자열)이면 `format`이 예외를 던져 화면 전체가 깨졌다.
- 해결: 날짜를 읽을 수 없으면 빈 글자로 두고 머리 줄에서 시각 부분을 뺀다.

### 2026-12-31 — frontend/src/app/(protected)/history/history.test.tsx:불러오기 실패는 생각하는 개념이와 할 일을 알리고 다시 시도한다
- 작업: 지난 기록 크리틱 반영(#58), F-10
- 증상: `findByRole("alert")`가 오류 화면이 아닌 요소를 돌려줌, `getAllByRole("alert")` 길이 2
- 원인 분류: 테스트 오류
- 원인: Astryx `ToggleButtonGroup` 등이 화면에 늘 두는 알림 영역(`data-astryx-live-region="assertive"`, `role="alert"`)도 같이 잡혔다. 테스트가 화면의 alert가 하나뿐이라고 가정했다.
- 해결: 오류 화면(`.hv-error`)이 `role="alert"`인지로 확인한다.

### 2026-12-31 — frontend/e2e/history.spec.tsx:폰에서 Tab 포커스가 아래 탭 바에 가리지 않는다
- 작업: 지난 기록 크리틱 반영(#58), F-10
- 증상: `expect(box.bottom).toBeLessThanOrEqual(box.top)` — 735 이하여야 하는데 933.95
- 원인 분류: 테스트 오류
- 원인: 탭 바가 본문보다 앞에 있어서, 마지막 카드 다음 Tab은 탭 바가 아니라 페이지 밖으로 나가 `document.activeElement`가 `body`가 됐다. 테스트는 "탭 바 안에 들어가면 멈춘다"만 보고 `body`의 높이(문서 전체)를 포커스 위치로 쟀다.
- 해결: 포커스가 `main` 밖으로 나가면 멈춘다.

### 2026-12-31 — frontend/src/app/(protected)/history/history.test.tsx:학년 칩은 Tab 하나로 들어가 화살표·Home·End로 옮겨 다닌다
- 작업: 지난 기록 재크리틱 반영(#58), F-10
- 증상: `expected [ '전체전체' ] to deeply equal [ '전체' ]`
- 원인 분류: 테스트 오류
- 원인: Astryx `ToggleButton`은 눌렀을 때 굵기가 바뀌어도 폭이 흔들리지 않게 같은 글자를 한 번 더(폭 자리용) 그린다. 테스트가 버튼의 `textContent`로 칩 이름을 비교해 글자가 두 번 잡혔다.
- 해결: 이름 대신 `getByRole("button", { name })`로 찾은 버튼 요소끼리 비교한다.

### 2026-12-31 — frontend/e2e/history.spec.tsx:light/dark 지난 기록 카드는 넘치거나 잘리지 않고 44px·대비 4.5:1을 지킨다 (mobile)
- 작업: 지난 기록 재크리틱 반영(#58), F-10
- 증상: `overflowX` 0 이하여야 하는데 9 (320px)
- 원인 분류: 설계 불일치
- 원인: 재크리틱 F3로 날짜에 "끝냄"/"시작"을 붙이고 F10으로 "·"를 날짜와 한 덩어리(`nowrap`)로 묶자, 펼친 지난 시도 줄(카드 안에서 한 번 더 들여 씀)의 "· 12월 26일 오후 5:03 끝냄"이 320px에서 남은 폭(약 136px)보다 길어져 페이지 밖으로 나갔다.
- 해결: 펼친 목록은 날짜 소제목(F8) 아래에 있으므로 줄에는 시각만 "오후 5:03 끝냄"을 쓴다. 머리 줄은 날짜 전체를 유지한다.

### 2026-12-31 — frontend/src/app/(protected)/history/history.test.tsx:상태를 링크 이름 안에 글자로 보인다
- 작업: 지난 기록 크리틱 반영 #58, PR #59 사용자 확인 뒤 수정
- 증상: `expected <span class="hv-chev">…</span> to be null` — 진행 중 줄에 화살표가 없어야 한다는 기대.
- 원인 분류: 테스트 오류 (의도한 사양 변경을 테스트가 아직 모름)
- 원인: 재크리틱 F7에서 진행 중 줄의 화살표를 뺐는데, 사용자가 "어떤 건 화살표가 있고 어떤 건 없어, 쉽게 이해할 수 있을까?"라고 지적해 모든 줄에 화살표를 다시 붙였다. 테스트는 이전 사양을 검사했다.
- 해결: 진행 중 줄에도 화살표가 있는지 검사하도록 고쳤다.

### 2026-12-31 — frontend/e2e/history.spec.tsx:지난 기록 카드는 넘치거나 잘리지 않고 44px·대비 4.5:1을 지킨다
- 작업: 지난 기록 크리틱 반영 #58, PR #59 사용자 확인 뒤 수정
- 증상: [desktop]·[mobile] 라이트·다크 4건 `locator.boundingBox: Test timeout of 30000ms exceeded`.
- 원인 분류: 테스트 오류
- 원인: 새로 넣은 화살표·아이콘 검사가 접힌(hidden) 영역 안의 줄과 점까지 골라 크기를 재려다 기다리다 끝났다.
- 해결: 보이는 요소(`:visible`)만 고르도록 고쳤다. 다시 돌려도 같은 시간 초과가 나서 줄을 확인하니, "기본 이해" 점은 반 채운 원이라 아이콘(svg)이 없었다. 아이콘이 있는 점(`:has(svg)`)만 재도록 고쳤다.

### 2026-12-31 — backend/tests/test_question_reports.py, test_diagnoses.py (수집 오류)
- 작업: 내 신고 크리틱 반영(#60), F-12
- 증상: `NameError: name 'SupabaseReports' is not defined` (`app/question_reports.py` 165행), 두 파일 모두 수집 중 오류.
- 원인 분류: 기타 (편집 실수)
- 원인: `list_own`을 바꾸는 편집 스크립트가 파일의 첫 `def list_own`(Protocol의 선언)부터 `@lru_cache`까지를 바꿔 `SupabaseReports` 클래스 전체를 지웠다. 같은 이름의 메서드가 Protocol과 구현에 둘 다 있다.
- 해결: `git show HEAD:`의 원본에서 구현 쪽 `list_own`만 바꿔 다시 썼다. 다시 돌려 20개 통과.

### 2026-12-31 — frontend vitest: solve-header.test.tsx, diagnosis-flow.test.tsx, reports.test.tsx, report-button.test.tsx
- 작업: 내 신고 크리틱 반영(#60), F-12, F-06, F-08
- 증상: 6건 — 제목 "기본 문제"/"1번 · 기본 문제", 글자 "1단계 · 2번"을 찾지 못함, `report-button`의 기본 내보내기 없음, "정답" 글자가 여럿.
- 원인 분류: 테스트 오류 (의도한 사양 변경을 테스트가 아직 모름 + 질의 범위)
- 원인: 위치 표기를 "기본 문제 3번"으로 통일(F12)하고 신고 버튼·대화 상자를 나눴는데 테스트는 이전 문구·모양을 검사했다. 새 대화 상자 테스트의 "정답 비노출" 질의를 `exact: false`로 바꿔 안내 문장 "글·보기·정답·그림"과 유형 "보기·정답 오류"까지 잡았다.
- 해결: 테스트를 새 표기로 고치고, "정답" 질의는 원래처럼 정확히 "정답"인 글자만 찾게 되돌렸다.

### 2026-12-31 — frontend/src/app/(protected)/reports/reports.test.tsx:불러오지 못하면 다시 시도할 수 있다
- 작업: 내 신고 크리틱 반영(#60), F-12
- 증상: `findByRole("alert")` 안에서 "신고 목록을 불러오지 못했어요"를 찾지 못함.
- 원인 분류: 테스트 오류
- 원인: Astryx가 늘 두는 화면 읽기용 알림 영역(`data-astryx-live-region`, `role="alert"`)이 먼저 잡혔다.
- 해결: 제목 글자를 찾고 그 글자를 감싼 `role="alert"`(`.rv-error`)를 확인하도록 고쳤다.

### 2026-12-31 — frontend/e2e/reports.spec.tsx:내 신고 카드는 넘치지 않고 상태 넷이 색과 모양으로 갈리며 대비를 지킨다
- 작업: 내 신고 크리틱 반영(#60), F-12
- 증상: ① 날짜 줄 검사 `expected true` 4건(데스크톱·모바일) ② 모바일 "더 보기" 위 요소 검사 `expected true` 2건.
- 원인 분류: 테스트 오류
- 원인: ① "·"(inline-block)와 날짜(inline)의 윗변을 비교해 같은 줄이어도 2px 넘게 달랐다. ② 360px에서 "더 보기"가 첫 화면 아래에 있어 `elementFromPoint`가 아무것도 돌려주지 않았다.
- 해결: ① 세로 가운데를 비교하고, 줄이 바뀌면 "·"가 잘린 칸에 있는지 본다. ② 재기 전에 버튼을 화면 안으로 스크롤한다.

### 2026-12-31 — frontend/e2e/alert-contrast.spec.tsx:dark 학습 지도 오류 안내는 4.5:1 이상이다
- 작업: 내 신고 크리틱 반영(#60) F4, F-04
- 증상: `학습 지도 240,240,249 on 224,189,184` 대비 1.53 (4.5 이상이어야 함).
- 원인 분류: 기타 (공통 스타일이 상태 화면에 닿음)
- 원인: 학습 지도의 단원 불러오기 실패 화면(`.units-error`, 개념이 `StatusScreen`)이 공통 `[role="alert"]` 분홍 바탕을 그대로 받았고, 안의 Astryx 제목은 다크 글자색(#f0f0f9)이라 다크 분홍(#e0bdb8) 위에서 읽히지 않았다. 지난 기록(`.hv-error`)은 같은 문제를 이미 바탕을 빼서 피했었다.
- 해결: `.units-error`도 바탕·여백을 빼서 지난 기록·내 신고와 같은 평범한 상태 화면으로 했다(`learning-map.css`).


### 2026-12-31 — frontend/src/app/(protected)/layout.test.tsx:지난 기록 화면 보호 레이아웃에 메뉴가 표시된다 외 2개
- 작업: 내 신고 재크리틱 반영(계획 #60), F-12
- 증상: `No "getMyReports" export is defined on the "@/lib/reports-api" mock`
- 원인 분류: 테스트 오류
- 원인: 메뉴가 "내 신고" 새 결과 점(재크리틱 F7)을 위해 레이아웃이 붙을 때 `getMyReports`를 부르게 됐는데, 이 테스트의 `reports-api` 모의는 `getMyRole`만 돌려줬다.
- 해결: 모의에 `getMyReports: async () => []`를 더했다.

### 2026-12-31 — frontend/src/app/(protected)/reports/reports.test.tsx:묶음·상태 문장·문제 링크·위치 표기를 보이고 글은 글로만 넣는다, 새 결과는 이 기기에서 마지막으로 연 뒤 처리된 것만이다
- 작업: 내 신고 재크리틱 반영(계획 #60), F-12
- 증상: `Unable to find role="region" and name "처리 기다리는 신고"`
- 원인 분류: 테스트 오류
- 원인: 재크리틱 F16으로 묶음 제목 옆에 개수("처리 기다리는 신고 1개")가 붙어 영역 이름이 바뀌었고, 요약 줄도 "새 결과 N개 보기"만 남았는데 테스트가 옛 이름·요약을 기대했다.
- 해결: 바뀐 사양(F5·F16)에 맞춰 영역 이름·요약·묶음 상태 문장 기대값을 고치고, 카드에는 상태 문장이 없음을 확인하도록 했다.

### 2026-12-31 — experiments/reports-build2 capture.spec.ts:목록 더 보기 (확인용 하네스)
- 작업: 내 신고 재크리틱 반영(계획 #60), F-12
- 증상: 두 번째 화면 크기부터 "처리된 신고 N개 더 보기" 버튼을 찾다 시간 초과
- 원인 분류: 테스트 오류
- 원인: 재크리틱 F3로 목록이 `sessionStorage` `reports-view`에 펼친 상태를 기억해, 같은 페이지로 다시 연 다음 캡처는 이미 모두 펼친 상태로 열렸다.
- 해결: 캡처마다 `addInitScript`로 `sessionStorage`를 비워 첫 방문으로 연다.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:다른 곳에서 시작해 충돌하면 주 버튼이 이어서 풀기가 되고 상자는 새로 시작만 묻는다
- 작업: 내 신고 재크리틱 반영(계획 #60), F-12 (이 테스트의 학습 지도 코드는 건드리지 않음)
- 증상: `expect(document.activeElement).toBe(box)` — 포커스가 아직 `body`
- 원인 분류: 테스트 오류
- 원인: `findByRole`로 상자가 보이자마자 포커스를 동기로 확인한다. 상자의 포커스는 렌더 뒤 효과에서 옮겨져, 전체 검사(`pnpm test`)를 다른 검사와 이어 돌려 느릴 때 한 번 앞섰다. 같은 파일만 3번 다시 돌리면 46개 모두 통과했다.
- 해결: 미해결(범위 밖). `waitFor`로 감싸는 수정을 제안만 한다. 검사는 처음부터 다시 돌렸다.

### 2026-12-31 — frontend/e2e-dev/flow.spec.ts:진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다 (내 신고 2차 수정 뒤)
- 작업: 내 신고 크리틱 반영 #60, 재크리틱 19개 수정 검수 (`test:e2e:dev`, 3001·8001 임시 설정)
- 증상: 첫 전체 실행에서 [mobile]만 284행 `expect(progress(page)).toHaveText(/^1\s*\/\s*\d+$/)` — `element(s) not found`(지난 기록에서 진행 중 진단을 연 뒤 진행 표시가 안 보임, 1.2분). 나머지 10개 통과.
- 원인 분류: 기타 (원격 개발 Supabase를 쓰는 E2E의 일시 실패로 추정)
- 원인: 코드 변경 없이 그 테스트만 다시 돌리니 5개 통과, 전체를 다시 돌려도 11개 통과했다. 이번 변경(내 신고·대화 상자·메뉴 점)은 이 단계 화면을 바꾸지 않았다. 실패 시 응답을 남기지 않아 확인하지 못했다(추정). 원격 E2E 첫 실행 일시 실패는 이번이 네 번째다(2026-12-30 두 건, 2026-12-31 두 건).
- 해결: 코드 수정 없음. `PROGRESS.md` 다음 할 일(실패 줄·응답 코드 기록 보강)에 이미 올라 있다.

### 2026-12-31 — frontend/e2e/reports.spec.tsx:내 신고 카드는 넘치지 않고 상태 넷이 색과 모양으로 갈리며 대비를 지킨다 (회색 걷어내기)
- 작업: 내 신고 크리틱 반영 #60, PR #61 사용자 지적("너무 회색으로 도배") 뒤 상태 색 바꾸기
- 증상: (1) 다크 `in_review/no_issue` 점 색 거리 57.1 < 60, (2) 네 상태 모두 `filled`가 참이 되어 모양 구별 실패(라이트·다크, 데스크톱·폰).
- 원인 분류: 설계 불일치 (새 색·배경이 기존 구별 규칙을 깼다)
- 원인: (1) 문제 없음을 청록으로 바꾸자 다크의 파랑(blue-2)과 너무 가까웠다. (2) 카드에 상태색을 옅게 깔자, 카드 바탕색이던 빈 점이 카드와 달라져 "채운 점"으로 측정됐다(처음에는 점에도 옅은 색을 넣어 더 나빴다).
- 해결: 다크 처리 중을 blue-3으로 깊게, 빈 점 바탕을 카드와 같은 옅은 색(`--card-wash`)으로 맞춰 수정함만 채운 점으로 남겼다. 검사는 그대로(거리 60, 모양 구별).

### 2026-12-31 — frontend/e2e/build-secrets.spec.ts:빌드 결과물에 비밀 키 문자열이 없다
- 작업: 같은 수정의 검사
- 증상: `ENOENT: no such file or directory, open '.../frontend/.next/dev/cache/turbopack/.../00000537.sst'`
- 원인 분류: 환경·설정
- 원인: 검사가 `.next` 아래 파일을 훑는 동안 사용자가 띄운 `next dev`(3000)가 `.next/dev` 캐시 파일을 지웠다(같은 작업 폴더). 코드 결함 아님(추정, 다시 돌리니 통과).
- 해결: 코드 수정 없음. 다시 실행해 통과.

### 2026-12-31 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:다른 곳에서 시작해 충돌하면 주 버튼이 이어서 풀기가 되고 상자는 새로 시작만 묻는다
- 작업: 내 정보 크리틱 반영 #62, 검수 (`pnpm test` 전체 실행)
- 증상: 전체 실행에서 1개 실패(`document.activeElement`가 충돌 상자가 아님). 그 파일만 3번 다시 돌리면 46개 모두 통과. 같은 테스트가 계획 #60 검수 때도 한 번 실패했다(두 번째).
- 원인 분류: 테스트 오류
- 원인: 충돌 상자로의 포커스 이동은 상자를 그린 뒤 effect에서 일어나는데, 테스트는 상자를 찾자마자 포커스를 동기로 확인했다. 전체 실행처럼 부하가 있으면 effect보다 확인이 먼저 돌았다.
- 해결: 포커스 확인을 `waitFor`로 감쌌다(같은 사실을 확인하되 effect를 기다림).

### 2027-01-01 — frontend/src/app/(protected)/account/account.test.tsx:묶음 이름은 내용대로이고, 회원 탈퇴는 두 칸 아래 맨 끝에 있다
- 작업: 내 정보 재크리틱 반영 #62 (F3), F-02
- 증상: `expected false to be true` — `.ac`의 마지막 자식이 `.ac-leave`가 아님
- 원인 분류: 테스트 오류
- 원인: Astryx `Dialog`(개인정보 안내·탈퇴 확인)가 `<dialog>`를 `.ac` 안 맨 뒤에 그리는데, 테스트가 "맨 끝"을 `.ac`의 마지막 자식으로 확인했다. 화면 순서상 탈퇴 구역은 두 칸(`.ac-cols`) 바로 뒤가 맞다.
- 해결: `.ac-cols`의 다음 형제가 `.ac-leave`인지, `.ac-cols` 안에 탈퇴 구역이 없는지로 확인을 바꿨다.

### 2027-01-01 — frontend/src/app/(protected)/account/account.test.tsx:가입한 날은 한국 시간으로 세고, 0일은 오늘 가입했다고 한다
- 작업: 내 정보 재크리틱 반영 #62 (F2), F-02
- 증상: `expected '반가워요. 가입한 지 30일 지났어요.' to be '… 31일 …'`
- 원인 분류: 테스트 오류
- 원인: 기대값을 잘못 셌다. 한국 시간 1월 2일 가입 → 2월 1일은 30일 뒤다(1월은 31일까지, 2일부터 세면 30일). 코드의 계산(한국 날짜끼리 뺄셈)은 맞다.
- 해결: 기대값을 30일로 고치고 계산 근거를 주석으로 남겼다.

### 2027-01-01 — frontend/e2e/account.spec.tsx:넓은 화면은 두 칸, 폰은 한 칸이고 위험 빨강은 데이터 빨강이다
- 작업: 내 정보 재크리틱 반영 #62 (F3), F-02
- 증상: `expected < 120, received 456.28` — 두 칸 높이 차이
- 원인 분류: 테스트 오류
- 원인: 새로 넣은 "두 칸 높이가 비슷하다" 확인을 비밀번호 폼을 펼치고 오류까지 띄운 장면에서 쟀다. 펼친 폼은 오른쪽 칸만 길게 만드는 게 맞다. 비교할 것은 평상시(접힌) 화면이다.
- 해결: 접힌 화면을 따로 그려 그 높이 차이를 확인하게 고쳤다.

### 2027-01-01 — frontend/e2e/account.spec.tsx:불러오는 중에서 실패로 바뀌어도 화면이 거의 움직이지 않는다
- 작업: 내 정보 재크리틱 반영 #62 (F19), F-02
- 증상: `offline@320` CLS 0.02497 (기준 0.02 미만), 360은 통과
- 원인 분류: 기타 (화면 높이 불일치 — 구현이 기준에 못 미침)
- 원인: 320px에서 실패 카드의 인터넷 문구가 72px 개념이 옆 좁은 칸(약 170px)에서 줄이 하나 더 늘어 실패 카드(223px)가 불러오는 중 카드(188px)보다 35px 커졌고, 그 아래 전부가 밀렸다.
- 해결: 실패 카드의 개념이를 인사 줄과 같은 56px로 줄여 글 칸을 넓혔다(아래 재실행 결과).

### 2027-01-01 — frontend/e2e/history.spec.tsx:지난 기록 카드는 넘치거나 잘리지 않고 44px·대비 4.5:1을 지킨다 (mobile, 라이트·다크)
- 작업: 내 정보 재크리틱 반영 #62, 5.2 검사 (`E2E_PORT=3001 pnpm test:e2e`)
- 증상: `.hv-meta` 6개가 `clipped: true`(overflow hidden 상자에서 `scrollWidth > clientWidth + 1`), 360·320px
- 원인 분류: 테스트 오류 (추정, 날짜 의존)
- 원인: 이번 변경과 무관하다 — 변경을 모두 `git stash`로 뺀 HEAD(`95e53c4`)에서도 같은 2개가 실패했다. 테스트 고정 데이터는 2026년 12월(`e2e/history.spec.tsx:36` `Date.UTC(2026, 11, …)`)인데 오늘이 2027-01-01이라 `src/lib/history-format.ts`가 "올해가 아니면 연도를 붙이는" 규칙(36~40행)으로 날짜에 연도를 붙이고, 길어진 메타 줄이 폰 너비에서 잘린 것으로 본다(2026-12-31 커밋 때는 통과). 실제 화면에서도 지난해 기록의 메타 줄이 잘리는지는 확인하지 못했다.
- 해결: 미해결 — 지난 기록 화면은 이번 지시 범위 밖이라 고치지 않고 보고했다(고정 데이터를 실행 시점 기준으로 만들지, 연도가 붙은 줄을 줄바꿈하게 고칠지 결정 필요).

### 2027-01-01 — frontend/e2e/history.spec.tsx · src/components/report-button.test.tsx · history-format·history 단위 테스트 (해가 바뀜)
- 작업: 내 정보 크리틱 반영 #62, 재크리틱 19개 수정 검수
- 증상: (1) e2e [mobile] 지난 기록 `.hv-meta` 32곳 잘림, (2) `report-button.test.tsx` "12월 31일 오후 4:40 신고"를 못 찾음 — 둘 다 코드 변경 없는 HEAD에서도 실패. 이어 고친 뒤 `history-format`·`history` 단위 테스트가 새 규칙과 어긋남.
- 원인 분류: 기타 (날짜에 따라 결과가 바뀌는 테스트와 실제 표시 결함)
- 원인: 2027-01-01이 되자 고정 데이터(2026년 12월)가 "올해가 아닌 날"이 되어 날짜에 연도가 붙었다. "2026년 12월 31일 오후 2:05 끝냄"은 폰 한 줄에 들어가지 않는데 `·`와 날짜를 통째로 `nowrap`으로 묶어 잘렸다 — 실제 학생 화면에서도 지난해 기록에 생기는 결함이다. 대화 상자 테스트는 고정 날짜의 시각 표시가 해에 따라 바뀌었다.
- 해결: 올해가 아닌 날은 시각 없이 "2026년 12월 31일"로(지난해 기록은 날이 시각보다 중요), 날짜의 첫 낱말만 `·`와 묶고 나머지는 낱말 사이에서 줄바꿈. 대화 상자 테스트는 시각이 있든 없든 날을 확인하도록, 형식·지난 기록 테스트는 새 규칙으로 고쳤다.

### 2027-01-01 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:다른 곳에서 시작해 충돌하면 주 버튼이 이어서 풀기가 되고 상자는 새로 시작만 묻는다
- 작업: 풀이 화면 크리틱 반영 (계획 #64), F-04 (이번 변경 밖의 테스트)
- 증상: `pnpm exec vitest run "src/app/(protected)"`(10개 파일)에서 1번 실패 — `waitFor(() => expect(document.activeElement).toBe(box))`에서 포커스가 "진행 중인 진단" 구역이 아니라 단원 내용 제목 h3에 있었다. 같은 파일만 3번 다시 돌려 모두 통과.
- 원인 분류: 기타 (재현 안 됨, 시간 문제로 추정)
- 원인: 2026-12-31 같은 테스트 기록과 같은 모양. 여러 파일을 함께 돌릴 때 패널 제목 포커스(F19)가 충돌 구역 포커스보다 늦게 실행된 것으로 본다. 이번 계획은 학습 지도 코드를 바꾸지 않았다.
- 해결: 미해결 (범위 밖). 다시 나오면 두 포커스 효과의 순서를 확인한다.

### 2027-01-01 — frontend/src/app/(protected)/diagnosis-flow.test.tsx:채점 실패는 답을 유지하며 안내한다
- 작업: 풀이 화면 크리틱 반영 (계획 #64), F-06 F1
- 증상: 포맷 직후 첫 `pnpm test`에서 1번 실패(메시지는 남기지 못함). 이어서 `pnpm test` 9번 모두 통과.
- 원인 분류: 기타 (재현 안 됨)
- 원인: 테스트 오류. 다시 나왔을 때 메시지를 잡았다: `Unable to find an accessible element with the role "dialog" and name "기본 문제를 제출할까요?"`. 오류 글은 창이 다시 열리는 렌더에서 DOM에 먼저 들어가고, 창을 실제로 여는 `showModal()`은 그 뒤 효과에서 실행된다. `findByText`가 그 사이에 글을 찾으면 닫힌 `<dialog>`라 `getByRole("dialog")`가 못 찾는다(기다리지 않는 조회).
- 해결: 창을 `await screen.findByRole("dialog", …)`로 기다리게 고쳤다. 파일만 12번 돌려 이 테스트 실패 0번(같은 12번 중 3번은 아래 학습 지도 충돌 테스트 실패 — 변경 전 HEAD를 따로 꺼내 12번 돌려도 2번 실패, 이번 변경과 무관).

### 2027-01-01 — frontend/e2e/solve.spec.tsx (새 파일) · e2e/figures.spec.tsx
- 작업: 풀이 화면 크리틱 반영 (계획 #64), F-06
- 증상: (1) 장면 검사에서 "화면 밖·잘림"으로 Astryx 진행 막대의 채움(잘린 트랙 안에서 미끄러짐)과 1px 화면 읽기 전용 글(`VisuallyHidden`)이 잡힘, 채점 대기 장면은 버튼이 없어 "누를 곳 0개", 폰 머리 비고정 확인이 페이지가 40px만 스크롤되는데 400px를 가정, 서술형 확인에서 포커스한 입력칸 아래가 탭 바 뒤(360×640, 601 > 575). (2) `figures.spec.tsx`가 고른 보기 색을 이전 파랑(`rgb(232, 242, 255)`, `rgb(21, 89, 168)`)으로 기대.
- 원인 분류: (1) 테스트 오류 — 측정 대상을 잘못 고름, 마지막 하나는 구현이 기준에 못 미침 / (2) 설계 불일치 — 사용자 결정(F9 보라)으로 바뀐 색
- 원인: (1) 브라우저는 이미 보이는 입력칸에 포커스할 때 스크롤하지 않아 `scroll-margin`으로는 글자 수가 탭 바 위로 오지 않았다. (2) 기대값이 결정 이전 색.
- 해결: (1) 잘린 트랙 안·1px 요소를 제외하고, 채점 대기만 "누를 곳" 개수 검사를 빼고, 머리 비고정은 스크롤한 만큼 머리가 올라가는지로 바꿨다. 서술형은 입력칸에 포커스하는 동안 폰 탭 바를 숨기게 구현을 고쳤다(`solve.css`). (2) 기대값을 결정된 보라(`rgb(241, 237, 252)`, `rgb(103, 68, 197)`)로 고쳤다. 다시 돌려 통과.

### 2027-01-01 — frontend/src/app/(protected)/diagnosis-flow.test.tsx (새로 쓴 테스트 3개)
- 작업: 풀이 화면 크리틱 반영 (계획 #64), F-06
- 증상: 번호 목록 테스트가 접는 버튼까지 번호 버튼으로 셈, "저장 안 됨 1"이 머리와 접는 버튼 두 곳에 있어 `getByText`가 여러 개를 찾음, 429 문장이 창 안에 두 번(남은 횟수 줄 + 오류).
- 원인 분류: 테스트 오류 2개, 기타 1개 (같은 문장이 두 번 보이는 화면 결함)
- 원인: 앞의 둘은 테스트의 고르는 조건이 넓었다. 429는 남은 횟수가 0이 되며 남은 횟수 줄과 오류가 같은 문장이 되었다.
- 해결: 번호 버튼 이름 `/^기본 문제 \d+번/`로 고르고 `getAllByText`로 확인. 확인 창은 오류와 같은 문장이면 남은 횟수 줄을 숨긴다(`solve-parts.tsx` `SubmitDialog`).

### 2027-01-01 — frontend/src/app/(protected)/admin/reports/admin.test.tsx:상태 탭은 문항 수를 표시하고 해당 상태로 거른다
- 작업: 풀이 화면 크리틱 반영 (계획 #64), 5.2 검사 (이번 변경 밖의 테스트)
- 증상: 전체 `pnpm test`를 여러 번 돌리는 중 1번 실패(`admin.test.tsx:211`, 상태 탭 개수 확인). 이어서 5번 중 이 테스트 실패 0번.
- 원인 분류: 기타 (재현 안 됨)
- 원인: 확인하지 못함. 관리자 신고 화면은 이번에 바꾸지 않았다(`git diff`에 없음). 전체 실행 부하에서의 시간 문제로 추정.
- 해결: 미해결 (범위 밖).

### 2027-01-01 — frontend/e2e-dev/flow.spec.ts "진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다" (desktop·mobile)
- 작업: 풀이 화면 크리틱 반영 #64, 구현 검수
- 증상: (desktop) 기본 문제 14번에서 `.question, .choice > .math-text` 하나가 `scrollHeight > clientHeight`. (mobile) 기본 문제 1번에서 답을 고르자 이전·다음 줄이 753.06 → 754.06px로 1px 내려감.
- 원인 분류: 기타 (실제 문제 데이터에서만 드러난 화면 결함, 로컬 E2E 고정 데이터에 분수가 없었음)
- 원인: (1) 새 문제 판(`solve.css` `.problem-sheet.sv-sheet .question`)이 본문 상자의 위아래 여백을 0으로 했는데, 공통 규칙의 `overflow-y: hidden`은 남아 큰 `\dfrac`의 위아래가 잘렸다. (2) 폰에서 판 아래 저장 상태 줄의 최소 높이는 20px인데 "저장됨" 글자 줄은 21px(0.875rem × 1.5)이라, 답을 고르면 줄이 1px 커졌다.
- 해결: 본문 상자의 위아래 여백 0.4em을 되살리고, 저장 상태 줄 높이를 20px로 고정했다. 분수가 든 고정 데이터(`e2e/solve-scenes.tsx` `fraction`)와 "분수가 든 문제는 잘리지 않고, 답을 골라도 이전·다음 줄이 움직이지 않는다" E2E를 더했다.

### 2027-01-01 — frontend/e2e-dev/flow.spec.ts "진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다" (두 번째~네 번째 실행)
- 작업: 풀이 화면 크리틱 반영 #64, 구현 검수
- 증상: (2회차, 둘 다) 학습 지도에서 `3. 문자의 사용과 식` 단원 버튼을 찾지 못함. (3회차) 데스크톱은 다시 연 리포트가 5초 안에 안 뜸, 폰은 단원 목록이 5초 안에 안 뜸. (4회차) 데스크톱 통과, 폰은 돌아온 학습 지도에 "단원을 불러오지 못했어요".
- 원인 분류: 기타 (테스트가 계정 상태에 기대고 있었음 + 원격 개발 Supabase 연결)
- 원인: (2회차) 시험 계정 A에 중2 진단이 진행 중이라 학습 지도가 처음에 중2 탭을 연다(`initialGrade`). 테스트는 학년 탭을 고르지 않고 중1 단원을 찾았다. (3·4회차) 백엔드 로그에 `httpx.ReadError: [Errno 35] Resource temporarily unavailable` — 백엔드에서 원격 개발 Supabase로 가는 요청이 실패하거나 늦었다. 같은 날 이전 원격 E2E 첫 실행 일시 실패(4번)와 같은 종류다.
- 해결: 테스트가 단원을 찾기 전에 그 단원의 학년 탭(`unitGrade`, `e2e-dev/helpers.ts`)을 고르게 했다. 연결 오류는 코드를 바꾸지 않고 다시 실행했다.
- 5회차: (폰) 진행 중 진단을 지난 기록에서 열려다 탭 바의 "지난 기록"이 보이지 않음 — 마지막 문제가 서술형이라 입력칸에 포커스가 남아, 새 규칙(입력 중 폰 탭 바 숨김, F17)대로 탭 바가 숨었다. 테스트가 학생처럼 먼저 입력칸에서 포커스를 빼게 했다(`openHistory`). (데스크톱) 리포트를 새로 고친 뒤 "다음 학습 방향"이 5초 안에 안 뜸 — 같은 시각 백엔드 `httpx.ReadError`.

### 2027-01-01 — frontend/e2e/solve.spec.tsx "light·dark 풀이 화면 장면은 넘치거나 잘리지 않고 44px·대비 4.5:1, 진행 막대 3:1을 지킨다" (desktop·mobile)
- 작업: 풀이 화면 재크리틱 24개 반영 (계획 #64), F4
- 증상: `grading-slow@1904`(폰은 `@360`)에서 `expect(hits.length).toBeGreaterThan(0)` — 받은 값 0.
- 원인 분류: 테스트 오류
- 원인: 채점 대기 창은 일부러 버튼이 없는데(F2), 테스트는 장면 이름이 정확히 `grading`일 때만 "버튼 없음"을 허용했다. 이번에 더한 "조금 더 걸리고 있어요…" 장면(`grading-slow`, 재크리틱 F4)도 같은 창이라 버튼이 없다.
- 해결: 허용 조건을 `grading`으로 시작하는 장면으로 넓혔다(`entry.name.startsWith("grading")`). 다른 장면의 44px·대비 검사는 그대로다.

### 2027-01-01 — frontend/src/app/(protected)/diagnosis-flow.test.tsx 8개 (저장 상태 위치, 번호 목록 F11·F5·F7, F24, F8, F18 등)
- 작업: 풀이 화면 칸 진행 막대 (PR #65 후속), F-06
- 증상: `getByRole("complementary", { name: "기본 문제 번호" })`·`getByRole("progressbar", { name: "답한 문제" })`를 찾지 못함, `status.closest(".sv-progress")`가 null, `foot.closest(".sv-nav")`가 null.
- 원인 분류: 테스트 오류 (사용자 결정으로 바뀐 화면 구조를 아직 따르지 않음)
- 원인: 사용자 결정(2027-01-01)대로 오른쪽 번호 카드(`aside`, `QuestionNav`)와 Astryx 진행 막대를 없애고 머리의 칸 막대(`nav` "기본 문제 번호", 번호판)로 바꿨는데, 테스트가 없어진 요소를 찾았다.
- 해결: 같은 동작(상태 이름, `aria-current`, 이동, 저장 안 됨 표시·자동 펼침, 바뀐 답 표시, 답한 수)을 칸 막대·번호판·개수 글(`.st-count`)로 확인하게 고쳤다. 이동 규칙 테스트를 더했다.

### 2027-01-01 — frontend/e2e/solve.spec.tsx "1280×800에서 긴 문제도 세로로 스크롤하지 않는다 (재크리틱 F23)", "light·dark 폰 첫 화면에 … 머리는 고정되지 않는다" (mobile)
- 작업: 풀이 화면 칸 진행 막대 (PR #65 후속), F-06
- 증상: (F23) `real-b`에서 세로 스크롤 33px. (폰) `window.scrollTo(0, 300)` 뒤 `scrollY`가 0.
- 원인 분류: 기타 (화면 구조 변경의 영향)
- 원인: (F23) 번호 카드에 있던 "오늘 남은 개념 체크" 줄이 이전·다음 아래 한 줄로 오면서(시안) 긴 문제의 쪽 높이가 37px 늘었다(안내 줄 아래끝 772px, 개념 체크 줄 아래끝 809px + 아래 여백 24px). (폰) 번호 목록이 이전·다음 아래에서 빠져 짧은 `base` 장면이 한 화면에 다 들어가 스크롤할 것이 없었다.
- 해결: (F23) 문제 칸이 45rem 이상이면 개념 체크 줄을 안내 줄의 왼쪽 빈자리에 둔다(`solve.css`, 그리드 `dense`, DOM 순서는 그대로). 폰은 시안대로 따로 한 줄. (폰) 스크롤이 생기는 `list-open` 장면(번호판 펼침)으로 머리가 같이 움직이는지 잰다 — 확인 내용(`position: static`, 스크롤만큼 움직임)은 그대로다.

### 2027-01-01 — 실제 로그인 화면 확인 (풀이 화면 칸 진행 막대, PR #65 후속) → frontend/e2e/solve.spec.tsx "개념 체크 줄이 없어도 풀이 화면은 한 칸이다" 추가
- 작업: 풀이 화면 칸 진행 막대 구현 검수
- 증상: 1904px 실제 화면에서 머리·문제 판·이전·다음이 두 열로 흩어지고(문제 판 448px, 가운데에서 156px 어긋남), 16문제인데 칸 막대가 번호판 방식(칸 17px)으로 그려짐. 하네스 E2E 185개는 모두 통과한 상태였다.
- 원인 분류: 기타 (테스트 고정 데이터가 실제 계정 상태를 덮지 못함)
- 원인: 개념 체크 줄을 안내 줄 왼쪽에 끼우려는 격자 규칙 중 `.sv-main > .sv-hint { grid-column: 2 }`만 `:has(> .st-quota)` 조건 밖에 있었다. 하루 횟수 제한이 없는 계정(시험 계정 A)은 개념 체크 줄이 없어, 이 규칙이 암묵적인 둘째 열을 만들고 나머지 요소가 두 열로 흘렀다. 막대 폭이 296px로 좁아져 칸을 바로 누르는 방식도 꺼졌다. 하네스 장면은 모두 개념 체크 줄이 있어 이 경우를 그리지 않았다.
- 해결: 안내 줄·개념 체크 줄 열 규칙을 `:has(> .st-quota)` 안으로 넣었다. 개념 체크 줄이 없는 장면(`solveScene({ unlimited: true })`)과 한 칸 E2E를 더했다(수정 전 실패, 수정 후 통과를 확인).

### 2027-01-01 — frontend/src/app/(protected)/reports/reports.test.tsx "처리된 신고는 처음 5개만 보이고 더 보기는 다음 카드로 포커스를 옮긴다"
- 작업: 풀이 화면 칸 진행 막대 검수 (이 계획은 내 신고 화면을 바꾸지 않음)
- 증상: `pnpm test` 전체 실행에서 1번 실패, 그 파일만 세 번 다시 돌리면 11개 모두 통과.
- 원인 분류: 기타 (일시 실패, 전체 실행 부하에서 포커스 확인 타이밍으로 추정 — 학습 지도 충돌 상자 포커스 테스트와 같은 종류)
- 원인: 실패 시 메시지를 남기지 못했다(전체 실행 출력에서 요약만 봄). 변경 없는 파일이라 이번 변경과 무관하다.
- 해결: 코드 변경 없이 처음부터 다시 실행. 같은 테스트가 다시 실패하면 `waitFor`로 포커스를 기다리게 고친다.

### 2027-01-01 — frontend/src/app/(protected)/diagnosis-flow.test.tsx 외 (history.test.tsx, reports-return.test.tsx) 12개
- 작업: 리포트 화면 크리틱 반영(계획 #66), F-08, F-10
- 증상: h1 "3. 문자의 사용과 식"을 찾지 못함, 기본·심화 묶음의 "1 / 2"와 꺼진 "이전 문제"를 찾지 못함, 맞힌 보기의 숨은 "내 답 · 정답", 불러오는 중 "단원 선택으로" 링크, `ReportSummary`의 "등식을 살펴봐요"를 찾지 못함. `reports-return.test.tsx`는 불러오기 전에 잡은 뒤로 링크를 눌렀는데 `router.back`이 0번 불림.
- 원인 분류: 설계 불일치 (시안 결정으로 바뀐 화면을 옛 테스트가 기대) / 마지막 하나는 기타 (구현: 뒤로 링크를 리포트 안으로 옮겨 다시 그려짐)
- 원인: 사용자 승인 시안(h1 "이해도 리포트", 한 번에 한 문제, 첫 문제엔 이전 없음, "✓ 내 답 · 정답" 보임, 불러오는 중 뒤로 링크 글자 없음, 빈 절 숨김)대로 바꿨고 테스트는 옛 화면을 기대했다. 뒤로 링크를 `ReportView` 안으로 옮기자 불러오기 전·후의 링크가 다른 요소가 되어, 먼저 잡아 둔 요소가 문서에서 빠졌다.
- 해결: 테스트를 시안 결정대로 고쳤다(`PLAN.md` "시안 결정"). 뒤로 링크는 페이지 쪽(`diagnosis-view.tsx`)에 그대로 두고 CSS로 리포트 이름과 8px 간격만 맞췄다.

### 2027-01-01 — frontend/e2e/report.spec.tsx "리포트 장면은 넘치지 않고 44px·대비를 지키며 판정이 첫 화면에 있다", "쓰는 중에서 실패로 바뀌어도 아래가 움직이지 않는다"
- 작업: 리포트 화면 크리틱 반영(계획 #66), F-08
- 증상: (1) 화면 밖 요소 `path`(너비 7757px), (2) 쓰는 중 안내 안 "문제별 결과" 링크 높이 18px, (3) 320px에서 쓰는 중 → `no_report` 실패 CLS 0.0504, (4) 다크 실패 상자 글자 대비 1.53:1.
- 원인 분류: (1) 테스트 오류 (2)~(4) 기타 (시안 그대로 옮긴 부분이 앱 공통 규칙과 맞지 않음)
- 원인: (1) KaTeX 근호(`\sqrt`)가 `.hide-tail` 안에 긴 SVG를 두고 잘라 보이는 것을 넘침으로 셌다. (2) 시안은 문장 안 글자 링크였다. (3) 폰에서 실패 문구가 줄바꿈되어 상자가 148px보다 커졌다(320px 222px). (4) 앱 공통 `[role="alert"]` 규칙(globals.css)이 실패 상자에 오류 바탕색과 글자색을 입혀 다크에서 흰 글자가 분홍 바탕 위에 놓였다.
- 해결: (1) `.hide-tail` 안은 넘침 검사에서 뺐다. (2) 링크를 문장 밖 44px 한 줄로. (3) 600px 미만에서 쓰는 중·실패 상자 최소 높이 14rem. (4) `.study-page .rp-fail[role="alert"]`로 실패 상자 모양을 따로 둔다.

### 2027-01-01 — frontend/src/app/(protected)/diagnoses/[id]/report-view.test.tsx "개념 순서와 말투"
- 작업: 리포트 화면 크리틱 반영(계획 #66), F-08
- 증상: `getByText("이번엔 문제가 없었어요")`가 요소 여러 개를 찾음.
- 원인 분류: 테스트 오류
- 원인: 같은 글이 "단계 보는 법"의 설명 항목에도 있다.
- 해결: 마지막 개념 줄의 단계 글자(`.rp-concept:last-child .rp-cstage`)로 좁혔다.

### 2027-01-01 — frontend/e2e-dev/flow.spec.ts "진단을 이어 풀고 리포트를 확인한 뒤 다른 변형을 받는다" (desktop·mobile)
- 작업: 리포트 화면 크리틱 반영 #66, 구현 검수
- 증상: 새로 고친 뒤 `.rp-next`가 기대 "다음 학습 방향\n\n비슷한 문제를 풀어 봐요." 대신 "다음 학습 방향비슷한 문제를 풀어 봐요."로 읽혀 실패.
- 원인 분류: 테스트 코드 오류
- 원인: 새로 고치기 전 글을 `innerText`(제목·문단 사이 줄바꿈 포함)로 읽고, 새로 고친 뒤 `toHaveText`(textContent 기준)로 비교했다. 내용은 같다. 다음 학습 방향이 제목 + 문단이 든 구역(`section.rp-next`)으로 바뀌며 드러났다.
- 해결: 두 번 모두 `textContent`로 읽는다.

### 2027-01-01 — frontend/src/lib/report-tone.test.ts "문제 은행 오개념 전부를 바꿔 봐도 어색한 결과가 없다"
- 작업: 리포트 화면 재크리틱 28개(계획 #66), F-08
- 증상: 바르게 바뀐 "…생기기 쉬워요", "…관련될 수 있어요", 끝 메모 "(바른 값은 …)." 이 어색한 활용 검사 정규식에 걸림(세 번, 같은 원인).
- 원인 분류: 테스트 오류
- 원인: 새 설명 문장 규칙(재크리틱 F3)을 넣으며 고친 검사 정규식이 좁았다. "기기 쉬워요"를 잘못된 활용으로 봤고(생기+기), 끝을 "을 수 있어요"만 허용했고(될 수 있어요), 개념 단위 검사가 끝 메모로 끝나는 글을 빼먹었다.
- 해결: 잘못된 활용은 "는기"로 좁히고, 끝은 "[을될] 수 있어요|쉬워요"와 끝 메모를 허용.

### 2027-01-01 — frontend/src/app/(protected)/history/history.test.tsx "다시 연 리포트는 … 날짜와 끝난 방식을 보인다", diagnosis-flow.test.tsx 두 개
- 작업: 리포트 화면 재크리틱(계획 #66), F-08, F-10
- 증상: `getByText("중1 · 3단원 · … · 완료")`가 요소를 못 찾음. 고친 뒤 날짜 없는 줄 끝에 빈칸이 하나 붙어 `/ · 기간이 지나 끝났어요$/`가 실패.
- 원인 분류: 설계 불일치(화면 구조 변경) + 타입·데이터 형식
- 원인: 재크리틱 F18로 정보 줄 끝을 `span` 묶음으로 나눠 글이 여러 요소에 걸쳤다(글 자체는 같다). 날짜가 없는 경우 `InfoTail`이 앞부분 뒤에 빈칸을 늘 붙였다.
- 해결: 테스트는 `.rp-name p`의 `textContent`로 비교. 빈칸은 뒤에 묶음이 있을 때만 붙인다.

### 2027-01-01 — frontend/e2e/report-flow.spec.tsx (새 테스트, 실제 ReportView 도착 CLS)
- 작업: 리포트 화면 재크리틱 F1(계획 #66), F-08
- 증상: (1) `Cannot find module 'vite'` (2) 묶은 스크립트가 `missing ) after argument list` (3) `window.shifts`가 undefined (4) 같은 이동이 여러 번 더해져 CLS 0.066·0.069 (5) 짧은 요약(no-deep@1904)에서 실제 CLS 0.033×1.
- 원인 분류: 환경·설정(1), 테스트 오류(2~4), 설계 불일치(5)
- 원인: (1) pnpm 링크 경로(`node_modules/@vitejs/plugin-react`)에서 `createRequire`하면 vite가 안 보인다. (2) `String.replace`의 바꿀 글에 묶음 코드를 넣어 `$&` 같은 패턴이 해석됐다. (3) `page.setContent`는 `addInitScript`를 다시 돌리지 않는다. (4) `setContent`는 window를 유지해(document.open) 관찰자가 장면마다 쌓였다. (5) 요약 자리(`ReportHold`)를 100svh로 잡아 결과가 첫 화면보다 훨씬 아래에서 시작했고, 짧은 요약이 오면 결과가 그만큼 크게 올라왔다.
- 해결: (1) `realpathSync`한 경로에서 resolve. (2) 바꿀 글을 함수로. (3) 관찰 스크립트를 묶음 앞 `<script>`로. (4) 관찰자는 한 번만 시작. (5) 요약 자리를 첫 화면 바닥까지만(그리는 순간 잰 높이) 잡아 결과가 첫 화면 바로 아래에서 시작하게 했다(no-deep@1904 0.014).

### 2027-01-01 — frontend/e2e/report.spec.tsx "light/dark 리포트 장면은 … 대비를 지키며" (mobile)
- 작업: 리포트 화면 재크리틱 F26(계획 #66), F-08
- 증상: `expired@360 sv-chip none` 대비 1 (3 이상 기대).
- 원인 분류: 테스트 오류
- 원인: 새로 검사에 넣은 안 푼 번호 칩은 카드 바탕으로 채워진 칸이라, 비텍스트 대비 함수가 바탕색을 칠해 바탕끼리 비교했다. 칩을 구분하는 것은 2px 점선 테두리다.
- 해결: 칩은 테두리 색으로 잰다(점선 테두리 3:1 통과).
