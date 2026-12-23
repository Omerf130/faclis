import type { Metadata } from "next";
import { RegisterForm } from "@/app/register/RegisterForm";
import styles from "@/app/auth/auth-card.module.scss";

export const metadata: Metadata = {
  title: "הרשמה",
};

export const instant = false;

export default function RegisterPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <RegisterCardHeader />
        <RegisterForm />
      </div>
    </main>
  );
}

function RegisterCardHeader() {
  return (
    <>
      <div className={styles.brandMark} aria-hidden>
        F
      </div>
      <h1 className={styles.title}>Faclis</h1>
      <p className={styles.subtitle}>יצירת חשבון לניהול פיננסי אישי</p>
    </>
  );
}