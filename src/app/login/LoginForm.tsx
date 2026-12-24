"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";
import { Input } from "@/components/ui/Input/Input";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { Button } from "@/components/ui/Button/Button";
import styles from "@/app/auth/auth-card.module.scss";

const initial: LoginState = {};

export function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl =
    searchParams.get("callbackUrl")?.startsWith("/") &&
    !searchParams.get("callbackUrl")!.startsWith("//")
      ? searchParams.get("callbackUrl")!
      : "/";

  const [state, formAction, pending] = useActionState(loginAction, initial);

  return (
    <form className={styles.form} action={formAction}>
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <Input
        label="שם משתמש"
        name="username"
        autoComplete="username"
        required
        disabled={pending}
      />
      <PasswordField
        label="סיסמה"
        name="password"
        autoComplete="current-password"
        required
        disabled={pending}
      />
      <Button type="submit" variant="primary" fullWidth disabled={pending}>
        {pending ? "מתחבר…" : "כניסה"}
      </Button>
      <p className={styles.switchLink}>
        עדיין אין לך חשבון? <Link href="/register">הרשמה</Link>
      </p>
    </form>
  );
}