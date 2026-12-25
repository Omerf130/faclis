"use client";

import { useActionState } from "react";
import { Lock, UserRound } from "lucide-react";
import {
  changePasswordAction,
  updateProfileAction,
  type PasswordFormState,
  type ProfileFormState,
} from "@/app/actions/account";
import { Card } from "@/components/ui/Card/Card";
import { Input } from "@/components/ui/Input/Input";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { Button } from "@/components/ui/Button/Button";
import { SettingsInstallSection } from "@/components/pwa/SettingsInstallSection";
import styles from "./SettingsView.module.scss";

type SettingsViewProps = {
  username: string;
  firstName: string;
  lastName: string;
};

const profileInitial: ProfileFormState = {};
const passwordInitial: PasswordFormState = {};

export function SettingsView({
  username,
  firstName,
  lastName,
}: SettingsViewProps) {
  const [profileState, profileAction, profilePending] = useActionState(
    updateProfileAction,
    profileInitial,
  );
  const [passwordState, passwordAction, passwordPending] = useActionState(
    changePasswordAction,
    passwordInitial,
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>הגדרות</h1>
        <p className={styles.subtitle}>ניהול חשבון אישי והעדפות בסיסיות</p>
      </header>

      <div className={styles.columns}>
        <Card padding="md" className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <UserRound size={18} className={styles.sectionIcon} aria-hidden />
            פרופיל אישי
          </h2>
          <form className={styles.form} action={profileAction}>
            {profileState.error ? (
              <p className={styles.error} role="alert">
                {profileState.error}
              </p>
            ) : null}
            {profileState.success ? (
              <p className={styles.success} role="status">
                {profileState.success}
              </p>
            ) : null}
            <Input
              label="שם משתמש"
              name="usernameDisplay"
              value={username}
              readOnly
              className={styles.readOnly}
            />
            <Input
              label="שם פרטי"
              name="firstName"
              defaultValue={firstName}
              autoComplete="given-name"
              required
              disabled={profilePending}
            />
            <Input
              label="שם משפחה"
              name="lastName"
              defaultValue={lastName}
              autoComplete="family-name"
              required
              disabled={profilePending}
            />
            <Button type="submit" variant="primary" disabled={profilePending}>
              {profilePending ? "שומר…" : "שמירת פרופיל"}
            </Button>
          </form>
        </Card>

        <Card padding="md" className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <Lock size={18} className={styles.sectionIcon} aria-hidden />
            שינוי סיסמה
          </h2>
          <form className={styles.form} action={passwordAction}>
            {passwordState.error ? (
              <p className={styles.error} role="alert">
                {passwordState.error}
              </p>
            ) : null}
            {passwordState.success ? (
              <p className={styles.success} role="status">
                {passwordState.success}
              </p>
            ) : null}
            <PasswordField
              label="סיסמה נוכחית"
              name="currentPassword"
              autoComplete="current-password"
              required
              disabled={passwordPending}
            />
            <PasswordField
              label="סיסמה חדשה"
              name="newPassword"
              autoComplete="new-password"
              required
              disabled={passwordPending}
            />
            <PasswordField
              label="אימות סיסמה חדשה"
              name="confirmPassword"
              autoComplete="new-password"
              required
              disabled={passwordPending}
            />
            <Button type="submit" variant="secondary" disabled={passwordPending}>
              {passwordPending ? "מעדכן…" : "עדכון סיסמה"}
            </Button>
          </form>
        </Card>

        <SettingsInstallSection />
      </div>
    </div>
  );
}