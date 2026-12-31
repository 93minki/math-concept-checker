"use client";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Fragment, type FormEvent, type ReactNode, type Ref } from "react";
import { PrivacyConsentContent } from "@/app/privacy-consent";
import Mascot from "@/components/mascot";
import { LogoutIcon } from "@/components/nav-icons";
import { ThemeSettingControl } from "@/components/theme-button";
import { useHydrated } from "@/lib/use-hydrated";
import "../history/history.css";
import "./account.css";

/**
 * "내 정보" (F-02, plan #62, mockup experiments/account-mockups/
 * account.html, re-critique 2026-12-31): 가입 정보 on the left; 비밀번호·
 * 로그아웃 and 화면 on the right; 회원 탈퇴 alone at the page's end.
 * `account.tsx` owns loading, the password steps and withdrawal; e2e
 * renders these parts as they are.
 */

export type AccountInfo = { email: string; createdAt: string; kakao: boolean };
/** Why the account could not be read (re-critique F1). */
export type LoadFailure = "session" | "offline" | "other";
export type AccountState =
  | { kind: "loading" }
  | { kind: "failed"; reason: LoadFailure }
  | { kind: "ready"; info: AccountInfo };

/** The one name for the consent text everywhere on this page (F10). */
export const privacyTitle = "개인정보 처리 안내";
export const accountSubtitle =
  "가입 정보를 확인하고, 화면 테마와 비밀번호를 바꿀 수 있어요.";
export const kakaoScope = " 카카오 연결도 함께 끊어요.";
export const withdrawScope =
  "계정과 지금까지의 진단 기록·리포트가 모두 지워지고 되돌릴 수 없어요.";

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
const DocIcon = () => (
  <Icon size={18}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
    <path d="M9 13h6M9 17h4" />
  </Icon>
);
const RetryIcon = () => (
  <Icon>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4v4h-4" />
  </Icon>
);
const AlertIcon = () => (
  <Icon size={18}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5" />
    <path d="M12 16v.5" />
  </Icon>
);
const DoneIcon = () => (
  <Icon size={22}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12 3 3 5-6" />
  </Icon>
);
const Chevron = () => (
  <span className="ac-chev">
    <Icon size={18}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  </span>
);

export function AccountHead() {
  return (
    <div className="hv-head">
      <h1 tabIndex={-1}>내 정보</h1>
      <p>{accountSubtitle}</p>
    </div>
  );
}

/** Calendar dates in Korea, whatever the device's clock zone (F2). */
const koreaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const koreaDay = (date: Date) => koreaDate.format(date).split("-").map(Number);

export function joinedText(createdAt: string) {
  const [year, month, day] = koreaDay(new Date(createdAt));
  return `${year}년 ${month}월 ${day}일`;
}
/** Whole days from the signup date to today, both in Korea. */
export function daysSinceJoined(createdAt: string, now = new Date()) {
  const toDay = (date: Date) => {
    const [year, month, day] = koreaDay(date);
    return Date.UTC(year, month - 1, day);
  };
  return Math.max(
    0,
    Math.round((toDay(now) - toDay(new Date(createdAt))) / 86_400_000),
  );
}
/** The one-line hello: only facts (re-critique F2). */
export function helloText(createdAt: string, now = new Date()) {
  const days = daysSinceJoined(createdAt, now);
  return days === 0
    ? "반가워요. 오늘 가입했어요."
    : `반가워요. 가입한 지 ${days}일 지났어요.`;
}

/** An email that may break only after "@" (re-critique F14). */
export function EmailText({ email }: { email: string }) {
  const at = email.indexOf("@");
  if (at < 0) return <span className="ac-email">{email}</span>;
  return (
    <span className="ac-email">
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </span>
  );
}

const failureText: Record<
  LoadFailure,
  { title: string; text: string; action: string }
> = {
  session: {
    title: "로그인이 끝났어요",
    text: "다시 로그인해 주세요.",
    action: "다시 로그인",
  },
  offline: {
    title: "계정 정보를 불러오지 못했어요",
    text: "인터넷 연결을 확인하고 다시 불러와 주세요. 테마와 개인정보 안내는 그대로 쓸 수 있어요.",
    action: "다시 불러오기",
  },
  other: {
    title: "계정 정보를 불러오지 못했어요",
    text: "잠시 뒤 다시 불러와 주세요. 테마와 개인정보 안내는 그대로 쓸 수 있어요.",
    action: "다시 불러오기",
  },
};

/**
 * 가입 정보: a small 개념이 hello, the signup details (or loading / failed)
 * and the consent text. Loading keeps the ready card's shape (the labels
 * with grey bars) so nothing below moves when it arrives (F19).
 */
export function AccountGroup({
  state,
  now,
  onRetry,
  onRelogin,
  reloginBusy = false,
  retryRef,
  onPrivacy,
}: {
  state: AccountState;
  /** Today, for the hello line (tests and static renders pin it). */
  now?: Date;
  onRetry?: () => void;
  onRelogin?: () => void;
  reloginBusy?: boolean;
  retryRef?: Ref<HTMLButtonElement>;
  onPrivacy?: () => void;
}) {
  const failure = state.kind === "failed" ? failureText[state.reason] : null;
  return (
    <section className="ac-group" aria-labelledby="ac-g-account">
      <h2 className="ac-heading" id="ac-g-account">
        가입 정보
      </h2>
      <div className="ac-card">
        {state.kind === "ready" && (
          <div className="ac-top">
            <div className="ac-hello">
              <Mascot mood="waving" size={56} />
              <p>{helloText(state.info.createdAt, now)}</p>
            </div>
            <dl className="ac-dl">
              <dt>가입 방식</dt>
              <dd>
                {state.info.kakao ? (
                  <>
                    카카오
                    <span className="ac-dd-note">
                      {" "}
                      · 카카오 계정으로 로그인해요
                    </span>
                  </>
                ) : (
                  "이메일"
                )}
              </dd>
              <dt>이메일</dt>
              <dd>
                {state.info.email ? (
                  <EmailText email={state.info.email} />
                ) : (
                  "이메일 없음"
                )}
              </dd>
              <dt>가입일</dt>
              <dd>{joinedText(state.info.createdAt)}</dd>
            </dl>
          </div>
        )}
        {state.kind === "loading" && (
          <div className="ac-top">
            <div className="ac-hello" role="status" aria-live="polite">
              <Mascot mood="waiting" size={56} />
              <p>계정 정보를 불러오고 있어요</p>
            </div>
            <div className="ac-dl" aria-hidden="true">
              {["가입 방식", "이메일", "가입일"].map((label) => (
                <Fragment key={label}>
                  <span className="ac-dt">{label}</span>
                  <span className="ac-skel-line">
                    <span className="ac-skel" />
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
        )}
        {failure && (
          <div className="ac-top ac-state ac-failed" role="alert">
            <Mascot mood="thinking" size={56} />
            <div className="ac-state-text">
              <h3>{failure.title}</h3>
              <p>{failure.text}</p>
              {state.kind === "failed" && state.reason === "session" ? (
                <Button
                  label={failure.action}
                  variant="primary"
                  size="lg"
                  isLoading={reloginBusy}
                  ref={retryRef}
                  onClick={onRelogin}
                />
              ) : (
                <Button
                  label={failure.action}
                  variant="secondary"
                  size="lg"
                  icon={<RetryIcon />}
                  ref={retryRef}
                  onClick={onRetry}
                />
              )}
            </div>
          </div>
        )}
        <div className="ac-row ac-split">
          <p className="ac-row-text">
            가입할 때 동의한 내용을 다시 볼 수 있어요.
          </p>
          <Button
            label={`${privacyTitle} 보기`}
            variant="secondary"
            size="lg"
            icon={<DocIcon />}
            aria-haspopup="dialog"
            onClick={onPrivacy}
          />
        </div>
      </div>
    </section>
  );
}

/** 화면: the stored theme, following the device included (F9, F14). */
export function ThemeGroup() {
  return (
    <section className="ac-group" aria-labelledby="ac-g-theme">
      <h2 className="ac-heading" id="ac-g-theme">
        화면
      </h2>
      <div className="ac-card">
        <div className="ac-row">
          <h3 className="ac-row-title">화면 테마</h3>
          <p className="ac-row-text" id="ac-theme-help">
            화면 위(넓은 화면은 왼쪽 아래)의 해·달 버튼을 누르면 여기 선택도
            라이트나 다크로 바뀌어요.
          </p>
          <ThemeSettingControl
            className="ac-theme"
            describedBy="ac-theme-help"
          />
        </div>
      </div>
    </section>
  );
}

export type PasswordValues = {
  current: string;
  password: string;
  repeat: string;
};
/** A failed change: wrong current password, no connection, too many tries,
 * anything else (re-critique F6). */
export type PasswordError = "wrong" | "offline" | "limit" | "failed" | null;
export const passwordFailText: Record<
  Exclude<PasswordError, "wrong" | null>,
  string
> = {
  offline: "인터넷 연결을 확인하고 다시 시도해 주세요.",
  limit: "너무 자주 시도했어요. 잠시 뒤 다시 시도해 주세요.",
  failed: "비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.",
};
export const minPassword = 6;
export type PasswordField = keyof PasswordValues;
/**
 * Each field's reason, said once "변경" was pressed (`checked`, re-critique
 * F7); the mismatch shows as soon as the repeat field has text.
 */
export function passwordIssues(values: PasswordValues, checked: boolean) {
  const issues: Partial<Record<PasswordField, string>> = {};
  if (checked && values.current === "")
    issues.current = "현재 비밀번호를 넣어 주세요";
  if (checked && values.password.length < minPassword)
    issues.password = `${minPassword}자 이상 넣어 주세요`;
  if (values.repeat !== "" && values.password !== values.repeat)
    issues.repeat = "새 비밀번호가 서로 달라요";
  else if (checked && values.repeat === "")
    issues.repeat = "새 비밀번호를 한 번 더 넣어 주세요";
  return issues;
}
export const passwordFields: PasswordField[] = [
  "current",
  "password",
  "repeat",
];
export const passwordFieldIds: Record<PasswordField, string> = {
  current: "current-password",
  password: "new-password",
  repeat: "repeat-password",
};

function FieldError({ id, text }: { id: string; text: string }) {
  return (
    <p className="ac-err" id={id}>
      <AlertIcon />
      <span>{text}</span>
    </p>
  );
}

/**
 * 비밀번호 바꾸기 (F3, F4, F8, F12, F15; re-critique F6, F7): folded behind
 * a button; open, three fields with the rule always shown. "변경" always
 * answers: pressed too early, each field says what is missing and focus
 * goes to the first. A wrong current password is said on that field and
 * any other failure above "변경". Before React runs, "변경" is a truly
 * disabled button so the browser never submits the form itself
 * (AGENTS.md 4.3, like ThemeButton).
 */
export function PasswordRow({
  email,
  open,
  values,
  error,
  done,
  checked = false,
  busy = false,
  onToggle,
  onChange,
  onCancel,
  onSubmit,
  toggleRef,
}: {
  email: string;
  open: boolean;
  values: PasswordValues;
  error: PasswordError;
  done: boolean;
  /** "변경" was pressed, so empty or short fields say why. */
  checked?: boolean;
  busy?: boolean;
  onToggle?: () => void;
  onChange?: (field: PasswordField, value: string) => void;
  onCancel?: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  toggleRef?: Ref<HTMLButtonElement>;
}) {
  const hydrated = useHydrated();
  const issues = passwordIssues(values, checked);
  const currentIssue =
    issues.current ?? (error === "wrong" ? "현재 비밀번호가 맞지 않아요" : "");
  const failText =
    error && error !== "wrong" ? passwordFailText[error] : undefined;
  const nativeSubmitState = { disabled: !hydrated };
  const describe = (...ids: (string | false)[]) =>
    ids.filter(Boolean).join(" ") || undefined;
  return (
    <div className="ac-row">
      <div className="ac-split">
        <div>
          <h3 className="ac-row-title">비밀번호</h3>
          <p className="ac-row-text">로그인할 때 쓰는 비밀번호를 바꿔요.</p>
        </div>
        <Button
          label="비밀번호 바꾸기"
          variant="secondary"
          size="lg"
          className="ac-disclose"
          endContent={<Chevron />}
          aria-expanded={open}
          aria-controls={open ? "ac-pw-form" : undefined}
          ref={toggleRef}
          onClick={onToggle}
        />
      </div>
      <div className="ac-live" role="status">
        {done && (
          <p className="ac-done">
            <DoneIcon />
            <span>
              비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써요.
            </span>
          </p>
        )}
      </div>
      {open && (
        <form
          className="ac-form"
          id="ac-pw-form"
          method="post"
          aria-label="비밀번호 바꾸기"
          noValidate
          onSubmit={onSubmit}
        >
          {/* Password managers pair the new password with this account (F15). */}
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            hidden
          />
          <div className="ac-field">
            <label htmlFor="current-password">현재 비밀번호</label>
            <input
              id="current-password"
              type="password"
              name="current_password"
              autoComplete="current-password"
              value={values.current}
              onChange={(event) => onChange?.("current", event.target.value)}
              aria-invalid={!!currentIssue || undefined}
              aria-describedby={describe(
                !!currentIssue && "current-password-err",
              )}
              required
            />
            {currentIssue && (
              <FieldError id="current-password-err" text={currentIssue} />
            )}
          </div>
          <div className="ac-field">
            <label htmlFor="new-password">새 비밀번호</label>
            <input
              id="new-password"
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={minPassword}
              value={values.password}
              onChange={(event) => onChange?.("password", event.target.value)}
              aria-invalid={!!issues.password || undefined}
              aria-describedby={describe(
                "new-password-hint",
                !!issues.password && "new-password-err",
              )}
              required
            />
            <p className="ac-hint" id="new-password-hint">
              {minPassword}자 이상
            </p>
            {issues.password && (
              <FieldError id="new-password-err" text={issues.password} />
            )}
          </div>
          <div className="ac-field">
            <label htmlFor="repeat-password">새 비밀번호 확인</label>
            <input
              id="repeat-password"
              type="password"
              name="password_confirmation"
              autoComplete="new-password"
              minLength={minPassword}
              value={values.repeat}
              onChange={(event) => onChange?.("repeat", event.target.value)}
              aria-invalid={!!issues.repeat || undefined}
              aria-describedby={describe(
                !!issues.repeat && "repeat-password-err",
              )}
              required
            />
            {issues.repeat && (
              <FieldError id="repeat-password-err" text={issues.repeat} />
            )}
          </div>
          {failText && (
            <p className="ac-err ac-err-form" id="ac-pw-fail" role="alert">
              <AlertIcon />
              <span>{failText}</span>
            </p>
          )}
          <div className="ac-buttons">
            <Button
              label="취소"
              variant="secondary"
              size="lg"
              isDisabled={busy}
              onClick={onCancel}
            />
            <Button
              {...nativeSubmitState}
              label="변경"
              type="submit"
              variant="primary"
              size="lg"
              isLoading={busy}
              aria-describedby={failText ? "ac-pw-fail" : undefined}
            />
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * 비밀번호·로그아웃: the password (email signups) and sign-out on phones
 * (F17). Kakao signups have no password here, so the group is "로그아웃"
 * and only shows below 900px (re-critique F5, F8). "·로그아웃" in the
 * heading hides with the row on wide screens.
 */
export function SecurityGroup({
  state,
  password,
  signOutBusy = false,
  signOutError = "",
  onSignOut,
}: {
  state: AccountState;
  password?: ReactNode;
  signOutBusy?: boolean;
  signOutError?: string;
  onSignOut?: () => void;
}) {
  const info = state.kind === "ready" ? state.info : null;
  const kakao = info?.kakao ?? false;
  return (
    <section
      className={kakao ? "ac-group ac-phone-only" : "ac-group"}
      aria-labelledby="ac-g-security"
    >
      <h2 className="ac-heading" id="ac-g-security">
        {kakao ? (
          "로그아웃"
        ) : (
          <>
            비밀번호<span className="ac-phone-only">·로그아웃</span>
          </>
        )}
      </h2>
      <div className="ac-card">
        {info && !kakao && password}
        {state.kind === "loading" && (
          <div className="ac-row ac-hold" aria-hidden="true">
            <span className="ac-skel" />
            <span className="ac-skel ac-skel-short" />
          </div>
        )}
        {state.kind === "failed" && (
          <div className="ac-row ac-hold">
            <p className="ac-row-text">
              {state.reason === "session"
                ? "다시 로그인하면 비밀번호 바꾸기와 회원 탈퇴가 보여요."
                : "비밀번호 바꾸기와 회원 탈퇴는 계정 정보를 불러오면 보여요."}
            </p>
          </div>
        )}
        {/* Phones have no sign-out in the tab bar (plan #56 decision 2);
            900px and up has it in the sidebar only. */}
        <div className="ac-row ac-phone-only">
          <div className="ac-split">
            <div>
              <h3 className="ac-row-title">로그아웃</h3>
              <p className="ac-row-text">이 기기에서 로그아웃해요.</p>
            </div>
            <Button
              label="로그아웃"
              variant="secondary"
              size="lg"
              icon={<LogoutIcon />}
              isDisabled={signOutBusy}
              onClick={onSignOut}
            />
          </div>
          {signOutError && (
            <p className="ac-err" role="alert">
              <AlertIcon />
              <span>{signOutError}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * 회원 탈퇴 at the page's very end, below a full-width rule, its text kept
 * narrow (re-critique F3). Only once the account has been read.
 */
export function LeaveSection({
  kakao,
  onWithdraw,
}: {
  kakao: boolean;
  onWithdraw?: () => void;
}) {
  return (
    <section className="ac-leave" aria-labelledby="ac-g-leave">
      <div className="ac-leave-body">
        <h2 id="ac-g-leave">회원 탈퇴</h2>
        <p>
          탈퇴하면 {withdrawScope}
          {kakao && kakaoScope}
        </p>
        <Button
          label="탈퇴하기"
          variant="secondary"
          size="lg"
          className="ac-withdraw"
          aria-haspopup="dialog"
          onClick={onWithdraw}
        />
      </div>
    </section>
  );
}

export function PrivacyDialog({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      purpose="info"
      width={560}
      maxHeight="85dvh"
    >
      <Layout
        header={
          <DialogHeader
            title={privacyTitle}
            subtitle="가입할 때 본 ‘개인정보 수집·이용 동의’와 같은 내용이에요."
          />
        }
        content={
          <LayoutContent>
            <div className="ac-dialog-text">
              <PrivacyConsentContent inDialog />
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              <Button
                label="닫기"
                variant="secondary"
                onClick={() => onOpenChange(false)}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

/** The records line in the withdrawal dialog: the count once it is read
 * from `GET /diagnoses/units` (re-critique F15). */
export function recordsText(records: number | null) {
  if (records === null) return "모든 진단 기록과 리포트";
  if (records === 0) return "진단 기록 (아직 없어요)";
  return `진단 기록 ${records}개와 그 리포트`;
}

export function WithdrawDialog({
  isOpen,
  kakao,
  records = null,
  busy,
  error,
  onOpenChange,
  onConfirm,
}: {
  isOpen: boolean;
  kakao: boolean;
  /** How many diagnoses go; null while unknown. */
  records?: number | null;
  busy: boolean;
  error: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!busy) onOpenChange(open);
      }}
      purpose="info"
      width={480}
    >
      <Layout
        header={<DialogHeader title="정말 탈퇴하시겠어요?" />}
        content={
          <LayoutContent>
            <div className="ac-dialog-text">
              <div className="ac-gone">
                <p id="ac-gone-title">지워지는 것</p>
                <ul aria-labelledby="ac-gone-title">
                  <li>계정 (로그인 정보와 가입 정보)</li>
                  <li>{recordsText(records)}</li>
                  {kakao && <li>카카오 연결</li>}
                </ul>
              </div>
              <p>지운 뒤에는 되돌릴 수 없어요.</p>
              {error && (
                <p className="ac-err" role="alert">
                  <AlertIcon />
                  <span>{error}</span>
                </p>
              )}
            </div>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button
                label="취소"
                variant="secondary"
                isDisabled={busy}
                onClick={() => onOpenChange(false)}
              />
              <Button
                label="탈퇴"
                variant="destructive"
                className="ac-withdraw-confirm"
                isDisabled={busy}
                isLoading={busy}
                onClick={onConfirm}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
