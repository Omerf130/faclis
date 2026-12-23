import type { Metadata } from "next";
import { LoginForm } from "@/app/login/LoginForm";
import styles from "@/app/auth/auth-card.module.scss";

export const metadata: Metadata = {
  title: "כניסה",
};

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const sp = await searchParams;
  const callbackUrl =
    sp.callbackUrl?.startsWith("/") && !sp.callbackUrl.startsWith("//")
      ? sp.callbackUrl
      : "/";

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <LoginCardHeader />
        <LoginForm callbackUrl={callbackUrl} />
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