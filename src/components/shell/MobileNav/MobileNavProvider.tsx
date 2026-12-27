"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { mobileNavDrawerMotion } from "@/components/shell/MobileNav/mobile-nav-motion";
import { X, Plus } from "lucide-react";
import { MAIN_NAV_ITEMS } from "@/config/navigation";
import { AppLink } from "@/components/shell/AppLink";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Button } from "@/components/ui/Button/Button";
import { useTransactionDialog } from "@/components/transactions/TransactionDialogProvider";
import styles from "./MobileNav.module.scss";

type MobileNavContextValue = {
  open: () => void;
  close: () => void;
};

const MobileNavContext = createContext<MobileNavContextValue | null>(null);

function MobileNavDrawerFooter({ onClose }: { onClose: () => void }) {
  const { openCreate } = useTransactionDialog();
  return (
    <div className={styles.mobileAction}>
      <Button
        variant="primary"
        fullWidth
        onClick={() => {
          openCreate();
          onClose();
        }}
      >
        <Plus size={16} aria-hidden />
        תנועה חדשה
      </Button>
    </div>
  );
}

export function MobileNavProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const drawerMotion = mobileNavDrawerMotion(reduceMotion);

  const close = useCallback(() => setIsOpen(false), []);
  const open = useCallback(() => setIsOpen(true), []);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, close]);

  useEffect(() => {
    if (isOpen) drawerRef.current?.focus();
  }, [isOpen]);

  return (
    <MobileNavContext.Provider value={{ open, close }}>
      {children}
      <AnimatePresence>
        {isOpen ? (
          <>
            <motion.button
              type="button"
              className={styles.overlay}
              aria-label="סגירת תפריט"
              initial={{ opacity: reduceMotion ? 1 : 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: reduceMotion ? 1 : 0 }}
              transition={drawerMotion.overlay}
              onClick={close}
            />
            <motion.aside
              className={styles.drawer}
              role="dialog"
              aria-modal="true"
              aria-label="ניווט ראשי"
              tabIndex={-1}
              ref={drawerRef}
              initial={drawerMotion.drawerInitial}
              animate={{ x: 0 }}
              exit={drawerMotion.drawerExit}
              transition={drawerMotion.drawer}
            >
              <div className={styles.drawerHeader}>
                <span className={styles.brand}>Faclis</span>
                <IconButton label="סגירת תפריט" size="sm" onClick={close}>
                  <X size={18} aria-hidden />
                </IconButton>
              </div>

              <nav className={styles.nav}>
                {MAIN_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                  const isActive =
                    href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(href);
                  return (
                    <AppLink
                      key={href}
                      href={href}
                      className={[styles.link, isActive ? styles.active : ""]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={close}
                    >
                      <Icon size={18} aria-hidden />
                      <span>{label}</span>
                    </AppLink>
                  );
                })}
              </nav>

              <MobileNavDrawerFooter onClose={close} />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </MobileNavContext.Provider>
  );
}

export function useMobileNav(): MobileNavContextValue {
  const ctx = useContext(MobileNavContext);
  if (!ctx) {
    throw new Error("useMobileNav must be used within MobileNavProvider");
  }
  return ctx;
}