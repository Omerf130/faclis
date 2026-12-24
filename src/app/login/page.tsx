import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/app/login/LoginForm";
import styles from "@/app/auth/auth-card.module.scss";

export const metadata: Metadata = {
  title: "כניסה",
};

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <LoginCardHeader />
        <Suspense fallback={<p className={styles.subtitle}>טוען…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}

function LoginCardHeader() {
  return (
    <>
      <div className={styles.brandMark} aria-hidden>
        F
      </div>
      <h1 className={styles.title}>Faclis</h1>
      <p className={styles.subtitle}>כניסה לניהול פיננסי אישי</p>
    </>
  );
}