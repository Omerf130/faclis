"use client";

import { Menu } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { useMobileNav } from "@/components/shell/MobileNav/MobileNavProvider";
import styles from "./MobileNav.module.scss";

export function MobileNavTrigger() {
  const { open } = useMobileNav();

  return (
    <div className={styles.trigger}>
      <IconButton label="פתיחת תפריט ניווט" size="sm" onClick={open}>
        <Menu size={18} aria-hidden />
      </IconButton>
    </div>
  );
}