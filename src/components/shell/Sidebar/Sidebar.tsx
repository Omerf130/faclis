"use client";

import { usePathname } from "next/navigation";
import { AppLink } from "@/components/shell/AppLink";
import { MAIN_NAV_ITEMS } from "@/config/navigation";
import styles from "./Sidebar.module.scss";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className={styles.sidebar} aria-label="ניווט ראשי">
      <div className={styles.brand}>
        <span className={styles.brandMark} aria-hidden>
          F
        </span>
        <div className={styles.brandText}>
          <span className={styles.brandName}>Faclis</span>
          <span className={styles.brandTagline}>ניהול פיננסי אישי</span>
        </div>
      </div>

      <nav className={styles.nav}>
        {MAIN_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <AppLink
              key={href}
              href={href}
              className={[styles.link, isActive ? styles.active : ""]
                .filter(Boolean)
                .join(" ")}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon className={styles.icon} size={18} aria-hidden />
              <span>{label}</span>
            </AppLink>
          );
        })}
      </nav>

    </aside>
  );
}