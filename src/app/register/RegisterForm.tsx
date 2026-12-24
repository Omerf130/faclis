"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { registerAction, type RegisterState } from "@/app/actions/auth";
import { Input } from "@/components/ui/Input/Input";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { Button } from "@/components/ui/Button/Button";
import styles from "@/app/auth/auth-card.module.scss";

const initial: RegisterState = {};

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, initial);
  const submittedRef = useRef(false);

  return (
    <form
      className={styles.form}
      action={formAction}
      onSubmit={() => {
        submittedRef.current = true;
      }}
    >
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div>
        <Input
          label="שם פרטי"
          name="firstName"
          autoComplete="given-name"
          required
          disabled={pending}
          aria-invalid={state.fieldErrors?.firstName ? true : undefined}
        />
        {state.fieldErrors?.firstName ? (
          <p className={styles.fieldError} role="alert">
            {state.fieldErrors.firstName}
          </p>
        ) : null}
      </div>
      <div>
        <Input
          label="שם משפחה"
          name="lastName"
          autoComplete="family-name"
          required
          disabled={pending}
        />
        {state.fieldErrors?.lastName ? (
          <p className={styles.fieldError} role="alert">
            {state.fieldErrors.lastName}
          </p>
        ) : null}
      </div>
      <div>
        <Input
          label="שם משתמש"
          name="username"
          autoComplete="username"
          required
          disabled={pending}
          dir="ltr"
          spellCheck={false}
        />
        {state.fieldErrors?.username ? (
          <p className={styles.fieldError} role="alert">
            {state.fieldErrors.username}
          </p>
        ) : null}
      </div>
      <PasswordField
        label="סיסמה"
        name="password"
        autoComplete="new-password"
        required
        disabled={pending}
        error={state.fieldErrors?.password}
        hint="הסיסמה חייבת להכיל לפחות 8 תווים"
      />
      <PasswordField
        label="אימות סיסמה"
        name="confirmPassword"
        autoComplete="new-password"
        required
        disabled={pending}
        error={state.fieldErrors?.confirmPassword}
      />
      <Button type="submit" variant="primary" fullWidth disabled={pending}>
        {pending ? "נרשמים…" : "הרשמה"}
      </Button>
      <p className={styles.switchLink}>
        כבר יש לך חשבון?{" "}
        <Link href="/login">התחברות</Link>
      </p>
    </form>
  );
}