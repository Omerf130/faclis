import styles from "@/components/reports/ReportsView.module.scss";

export default function ReportsLoading() {
  return (
    <div className={styles.page} aria-busy="true" aria-live="polite">
      <span className="sr-only">טוען דוחות…</span>
      <div className={styles.skeleton} style={{ height: 56 }} />
      <div className={styles.skeleton} style={{ height: 40 }} />
      <div className={styles.skeletonGrid}>
        <div className={styles.skeleton} style={{ height: 180 }} />
        <div className={styles.skeleton} style={{ height: 180 }} />
      </div>
      <div className={styles.skeletonGrid}>
        <div className={styles.skeleton} style={{ height: 260 }} />
        <div className={styles.skeleton} style={{ height: 260 }} />
      </div>
    </div>
  );
}