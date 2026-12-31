"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { deleteAccount, getHistoryUnits } from "@/lib/diagnosis-api";
import { createClient } from "@/lib/supabase/client";
import { useSignOut } from "@/lib/use-sign-out";
import {
  AccountGroup,
  AccountHead,
  LeaveSection,
  PasswordRow,
  PrivacyDialog,
  SecurityGroup,
  ThemeGroup,
  WithdrawDialog,
  passwordFieldIds,
  passwordFields,
  passwordIssues,
  type AccountState,
  type LoadFailure,
  type PasswordError,
  type PasswordValues,
} from "./account-view";

const empty: PasswordValues = { current: "", password: "", repeat: "" };

/**
 * Supabase Auth errors (`@supabase/auth-js` 2.119.0): a server session that
 * ended comes back as `AuthSessionMissingError` (`session_not_found`,
 * lib/fetch.js) or a 401/403 / session code; no connection is
 * `AuthRetryableFetchError` with status 0 (or a thrown fetch TypeError);
 * too many tries is 429 `over_request_rate_limit` (lib/error-codes.d.ts).
 */
const sessionCodes = new Set([
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "bad_jwt",
  "no_authorization",
  "user_not_found",
]);
type AuthFailure = LoadFailure | "limit";
export function authFailure(error: unknown): AuthFailure {
  if (error instanceof TypeError) return "offline";
  if (!error || typeof error !== "object") return "other";
  const { name, status, code } = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
  };
  if (
    name === "AuthSessionMissingError" ||
    status === 401 ||
    status === 403 ||
    (typeof code === "string" && sessionCodes.has(code))
  )
    return "session";
  if (name === "AuthRetryableFetchError" && status === 0) return "offline";
  if (status === 429 || code === "over_request_rate_limit") return "limit";
  return "other";
}

/** The signed-in user's own details from Supabase (F-02). */
async function readAccount(): Promise<AccountState> {
  try {
    const { data, error } = await createClient().auth.getUser();
    if (error || !data.user) {
      const reason = error ? authFailure(error) : "session";
      return { kind: "failed", reason: reason === "limit" ? "other" : reason };
    }
    return {
      kind: "ready",
      info: {
        email: data.user.email ?? "",
        createdAt: data.user.created_at,
        kakao: data.user.app_metadata.provider === "kakao",
      },
    };
  } catch (error) {
    const reason = authFailure(error);
    return { kind: "failed", reason: reason === "limit" ? "other" : reason };
  }
}

export default function Account() {
  const router = useRouter();
  const signOut = useSignOut();
  const [state, setState] = useState<AccountState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retryRef = useRef<HTMLButtonElement>(null);
  const [relogin, setRelogin] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [records, setRecords] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<PasswordValues>(empty);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<PasswordError>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void readAccount().then((next) => {
      if (!active) return;
      setState(next);
      // Failed again after "다시 불러오기": keep focus on it.
      if (next.kind === "failed" && attempt > 0)
        window.setTimeout(() => retryRef.current?.focus(), 0);
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  const info = state.kind === "ready" ? state.info : null;
  const focusField = (id: string) => document.getElementById(id)?.focus();

  function fold() {
    setOpen(false);
    setValues(empty);
    setChecked(false);
    setError(null);
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!info?.email || info.kakao || busy) return;
    // Every field says what is missing; focus goes to the first (F7).
    const issues = passwordIssues(values, true);
    const first = passwordFields.find((field) => issues[field]);
    if (first) {
      setChecked(true);
      setError(null);
      focusField(passwordFieldIds[first]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const auth = createClient().auth;
      // 1. The current password must be right (DESIGN.md /account).
      const checkedIn = await auth.signInWithPassword({
        email: info.email,
        password: values.current,
      });
      if (checkedIn.error) {
        // Only a wrong password is called wrong; no connection and too many
        // tries say so; anything else is a failure to try again (F3, F6).
        if (checkedIn.error.code === "invalid_credentials") {
          setError("wrong");
          focusField(passwordFieldIds.current);
        } else setError(passwordError(checkedIn.error));
        return;
      }
      // 2. Then change it.
      const updated = await auth.updateUser({
        password: values.password,
        current_password: values.current,
      });
      if (updated.error) {
        setError(passwordError(updated.error));
        return;
      }
      fold();
      setDone(true);
      toggleRef.current?.focus();
    } catch (thrown) {
      setError(passwordError(thrown));
    } finally {
      setBusy(false);
    }
  }
  async function signInAgain() {
    // The server session is gone: clear this device's copy, then /login,
    // even if clearing fails (re-critique F1).
    setRelogin(true);
    await createClient()
      .auth.signOut({ scope: "local" })
      .catch(() => {});
    router.replace("/login");
    router.refresh();
  }
  function openWithdraw() {
    setDeleteError("");
    setRecords(null);
    setConfirm(true);
    // What goes, counted from the history cards (re-critique F15); without
    // it the dialog says "all".
    getHistoryUnits()
      .then((cards) =>
        setRecords(
          cards.reduce(
            (sum, card) => sum + card.attempt_count + card.no_result_count,
            0,
          ),
        ),
      )
      .catch(() => setRecords(null));
  }
  async function withdraw() {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteAccount();
    } catch {
      setDeleteError("탈퇴하지 못했어요. 다시 시도해 주세요.");
      setDeleting(false);
      return;
    }
    await createClient()
      .auth.signOut()
      .catch(() => {});
    router.push("/");
    router.refresh();
  }

  return (
    <div className="history-view ac">
      <AccountHead />
      <div className="ac-cols">
        <div className="ac-col">
          <AccountGroup
            state={state}
            retryRef={retryRef}
            onRetry={() => {
              setState({ kind: "loading" });
              setAttempt((count) => count + 1);
            }}
            onRelogin={() => void signInAgain()}
            reloginBusy={relogin}
            onPrivacy={() => setPrivacy(true)}
          />
        </div>
        <div className="ac-col">
          <SecurityGroup
            state={state}
            password={
              info && (
                <PasswordRow
                  email={info.email}
                  open={open}
                  values={values}
                  error={error}
                  done={done}
                  checked={checked}
                  busy={busy}
                  toggleRef={toggleRef}
                  onToggle={() => {
                    if (open) fold();
                    else {
                      setOpen(true);
                      setDone(false);
                    }
                  }}
                  onChange={(field, value) => {
                    setValues((before) => ({ ...before, [field]: value }));
                    if (field === "current" || (error && error !== "wrong"))
                      setError(null);
                  }}
                  onCancel={() => {
                    fold();
                    toggleRef.current?.focus();
                  }}
                  onSubmit={(event) => void changePassword(event)}
                />
              )
            }
            signOutBusy={signOut.busy}
            signOutError={signOut.error}
            onSignOut={() => void signOut.signOut()}
          />
          <ThemeGroup />
        </div>
      </div>
      {info && <LeaveSection kakao={info.kakao} onWithdraw={openWithdraw} />}
      <PrivacyDialog isOpen={privacy} onOpenChange={setPrivacy} />
      <WithdrawDialog
        isOpen={confirm}
        kakao={info?.kakao ?? false}
        records={records}
        busy={deleting}
        error={deleteError}
        onOpenChange={setConfirm}
        onConfirm={() => void withdraw()}
      />
    </div>
  );
}

function passwordError(error: unknown): Exclude<PasswordError, "wrong" | null> {
  const failure = authFailure(error);
  return failure === "offline" || failure === "limit" ? failure : "failed";
}
