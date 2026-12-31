"use client";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import type { FormEvent, ReactNode, Ref } from "react";
import { PrivacyConsentContent } from "@/app/privacy-consent";
import Mascot from "@/components/mascot";
import { LogoutIcon } from "@/components/nav-icons";
import { ThemeSettingControl } from "@/components/theme-button";
import { useHydrated } from "@/lib/use-hydrated";
import "../history/history.css";
import "./account.css";

/**
 * "내 정보" (F-02, plan #62, mockup experiments/account-mockups/
 * account.html): 내 계정 · 화면 · 보안·계정, and 회원 탈퇴 apart at the foot.
 * `account.tsx` owns loading, the password steps and withdrawal; e2e
 * renders these parts as they are.
 */

export type AccountInfo = { email: string; createdAt: string; kakao: boolean };
export type AccountState =
  | { kind: "loading" }
  | { kind: "failed" }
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

export function joinedText(createdAt: string) {
  const joined = new Date(createdAt);
  return `${joined.getFullYear()}년 ${joined.getMonth() + 1}월 ${joined.getDate()}일`;
}

/** 내 계정: the signup details (or loading / failed) and the consent text. */
export function AccountGroup({
  state,
  onRetry,
  retryRef,
  onPrivacy,
}: {
  state: AccountState;
  onRetry?: () => void;
  retryRef?: Ref<HTMLButtonElement>;
  onPrivacy?: () => void;
}) {
  return (
    <section className="ac-group" aria-labelledby="ac-g-account">
      <h2 className="ac-heading" id="ac-g-account">
        내 계정
      </h2>
      <div className="ac-card">
        {state.kind === "ready" && (
          <dl className="ac-dl">
            <dt>가입 방식</dt>
            <dd>{state.info.kakao ? "카카오" : "이메일"}</dd>
            <dt>이메일</dt>
            <dd>{state.info.email || "이메일 없음"}</dd>
            <dt>가입일</dt>
            <dd>{joinedText(state.info.createdAt)}</dd>
          </dl>
        )}
        {state.kind === "loading" && (
          <div className="ac-state" role="status" aria-live="polite">
            <Mascot mood="waiting" size={72} />
            <p>계정 정보를 불러오고 있어요</p>
          </div>
        )}
        {state.kind === "failed" && (
          <div className="ac-state ac-failed" role="alert">
            <Mascot mood="thinking" size={88} />
            <div className="ac-state-text">
              <h3>계정 정보를 불러오지 못했어요</h3>
              <p>
                인터넷 연결을 확인하고 다시 불러와 주세요. 테마와 개인정보
                안내는 그대로 쓸 수 있어요.
              </p>
              <Button
                label="다시 불러오기"
                variant="secondary"
                size="lg"
                icon={<RetryIcon />}
                ref={retryRef}
                onClick={onRetry}
              />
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
            화면 위(넓은 화면은 왼쪽 아래)의 해·달 버튼은 라이트와 다크만
            바꿔요. 기기 설정에 맞추려면 여기서 ‘시스템 설정 따르기’를 골라요.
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
export type PasswordError = "wrong" | "failed" | null;
export const minPassword = 6;
export const passwordReady = (values: PasswordValues) =>
  values.current !== "" &&
  values.password.length >= minPassword &&
  values.password === values.repeat;

/**
 * 비밀번호 바꾸기 (F3, F4, F8, F12, F15): folded behind a button; open, three
 * fields with the rule always shown, the mismatch said under the repeat
 * field, a wrong current password on that field and any other failure above
 * "변경". Before React runs, "변경" is a truly disabled button so the
 * browser never submits the form itself (AGENTS.md 4.3, like ThemeButton).
 */
export function PasswordRow({
  email,
  open,
  values,
  error,
  done,
  busy = false,
  onToggle,
  onChange,
  onCancel,
  onSubmit,
  toggleRef,
  currentRef,
}: {
  email: string;
  open: boolean;
  values: PasswordValues;
  error: PasswordError;
  done: boolean;
  busy?: boolean;
  onToggle?: () => void;
  onChange?: (field: keyof PasswordValues, value: string) => void;
  onCancel?: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  toggleRef?: Ref<HTMLButtonElement>;
  currentRef?: Ref<HTMLInputElement>;
}) {
  const hydrated = useHydrated();
  const mismatch = values.repeat !== "" && values.password !== values.repeat;
  const ready = passwordReady(values);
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
              aria-invalid={error === "wrong" || undefined}
              aria-describedby={describe(
                error === "wrong" && "current-password-err",
              )}
              ref={currentRef}
              required
            />
            {error === "wrong" && (
              <p className="ac-err" id="current-password-err">
                <AlertIcon />
                <span>현재 비밀번호가 맞지 않아요</span>
              </p>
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
              aria-describedby="new-password-hint"
              required
            />
            <p className="ac-hint" id="new-password-hint">
              {minPassword}자 이상
            </p>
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
              aria-invalid={mismatch || undefined}
              aria-describedby={describe(mismatch && "repeat-password-err")}
              required
            />
            {mismatch && (
              <p className="ac-err" id="repeat-password-err">
                <AlertIcon />
                <span>새 비밀번호가 서로 달라요</span>
              </p>
            )}
          </div>
          {error === "failed" && (
            <p className="ac-err ac-err-form" id="ac-pw-fail" role="alert">
              <AlertIcon />
              <span>
                비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.
              </span>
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
              isDisabled={!ready}
              isLoading={busy}
              aria-describedby={error === "failed" ? "ac-pw-fail" : undefined}
            />
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * 보안·계정: the password (email signups), sign-out on phones (F17) and
 * 회원 탈퇴 apart below a divider (F6, F16).
 */
export function SecurityGroup({
  state,
  password,
  signOutBusy = false,
  signOutError = "",
  onSignOut,
  onWithdraw,
}: {
  state: AccountState;
  password?: ReactNode;
  signOutBusy?: boolean;
  signOutError?: string;
  onSignOut?: () => void;
  onWithdraw?: () => void;
}) {
  const info = state.kind === "ready" ? state.info : null;
  return (
    <section className="ac-group" aria-labelledby="ac-g-security">
      <h2 className="ac-heading" id="ac-g-security">
        보안·계정
      </h2>
      <div className="ac-card">
        {info && !info.kakao && password}
        {info?.kakao && (
          <div className="ac-row">
            <h3 className="ac-row-title">비밀번호</h3>
            <p className="ac-row-text">
              카카오로 가입해서 이 서비스의 비밀번호는 따로 없어요. 카카오
              계정으로 로그인해요.
            </p>
          </div>
        )}
        {state.kind === "loading" && (
          <div className="ac-row" aria-hidden="true">
            <span className="ac-skel" />
            <span className="ac-skel ac-skel-short" />
          </div>
        )}
        {state.kind === "failed" && (
          <div className="ac-row">
            <p className="ac-row-text">
              비밀번호 바꾸기와 회원 탈퇴는 계정 정보를 불러오면 보여요.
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
      {info && (
        <section className="ac-leave" aria-labelledby="ac-g-leave">
          <h3 id="ac-g-leave">회원 탈퇴</h3>
          <p>
            탈퇴하면 {withdrawScope}
            {info.kakao && kakaoScope}
          </p>
          <Button
            label="탈퇴하기"
            variant="secondary"
            size="lg"
            className="ac-withdraw"
            aria-haspopup="dialog"
            onClick={onWithdraw}
          />
        </section>
      )}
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
            subtitle="가입할 때 동의한 내용이에요."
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

export function WithdrawDialog({
  isOpen,
  kakao,
  busy,
  error,
  onOpenChange,
  onConfirm,
}: {
  isOpen: boolean;
  kakao: boolean;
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
              <p>
                {withdrawScope}
                {kakao && kakaoScope}
              </p>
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
