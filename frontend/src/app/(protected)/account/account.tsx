"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { deleteAccount } from "@/lib/diagnosis-api";
import { createClient } from "@/lib/supabase/client";
import { useSignOut } from "@/lib/use-sign-out";
import {
  AccountGroup,
  AccountHead,
  PasswordRow,
  PrivacyDialog,
  SecurityGroup,
  ThemeGroup,
  WithdrawDialog,
  passwordReady,
  type AccountState,
  type PasswordError,
  type PasswordValues,
} from "./account-view";

const empty: PasswordValues = { current: "", password: "", repeat: "" };

/** The signed-in user's own details from Supabase (F-02). */
async function readAccount(): Promise<AccountState> {
  try {
    const { data, error } = await createClient().auth.getUser();
    if (error || !data.user) return { kind: "failed" };
    return {
      kind: "ready",
      info: {
        email: data.user.email ?? "",
        createdAt: data.user.created_at,
        kakao: data.user.app_metadata.provider === "kakao",
      },
    };
  } catch {
    return { kind: "failed" };
  }
}

export default function Account() {
  const router = useRouter();
  const signOut = useSignOut();
  const [state, setState] = useState<AccountState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retryRef = useRef<HTMLButtonElement>(null);
  const [privacy, setPrivacy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<PasswordValues>(empty);
  const [error, setError] = useState<PasswordError>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const currentRef = useRef<HTMLInputElement>(null);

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

  function fold() {
    setOpen(false);
    setValues(empty);
    setError(null);
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!info?.email || info.kakao || busy || !passwordReady(values)) return;
    setBusy(true);
    setError(null);
    try {
      const auth = createClient().auth;
      // 1. The current password must be right (DESIGN.md /account).
      const checked = await auth.signInWithPassword({
        email: info.email,
        password: values.current,
      });
      if (checked.error) {
        // Only a wrong password is called wrong; anything else (no
        // connection, rate limit) is a failure to try again (F3).
        if (checked.error.code === "invalid_credentials") {
          setError("wrong");
          currentRef.current?.focus();
        } else setError("failed");
        return;
      }
      // 2. Then change it.
      const updated = await auth.updateUser({
        password: values.password,
        current_password: values.current,
      });
      if (updated.error) throw updated.error;
      fold();
      setDone(true);
      toggleRef.current?.focus();
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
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
            onPrivacy={() => setPrivacy(true)}
          />
          <ThemeGroup />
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
                  busy={busy}
                  toggleRef={toggleRef}
                  currentRef={currentRef}
                  onToggle={() => {
                    if (open) fold();
                    else {
                      setOpen(true);
                      setDone(false);
                    }
                  }}
                  onChange={(field, value) => {
                    setValues((before) => ({ ...before, [field]: value }));
                    if (field === "current" || error === "failed")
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
            onWithdraw={() => {
              setDeleteError("");
              setConfirm(true);
            }}
          />
        </div>
      </div>
      <PrivacyDialog isOpen={privacy} onOpenChange={setPrivacy} />
      <WithdrawDialog
        isOpen={confirm}
        kakao={info?.kakao ?? false}
        busy={deleting}
        error={deleteError}
        onOpenChange={setConfirm}
        onConfirm={() => void withdraw()}
      />
    </div>
  );
}
