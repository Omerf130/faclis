"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageHeading } from "@/components/ui/PageHeading/PageHeading";
import { Button } from "@/components/ui/Button/Button";
import { Input } from "@/components/ui/Input/Input";
import { Dialog } from "@/components/ui/Dialog/Dialog";
import type { CategoryDTO } from "@/app/actions/categories";
import {
  archiveCategoryAction,
  createCategoryAction,
  updateCategoryAction,
} from "@/app/actions/categories";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { TRANSACTION_KIND_LABELS_PLURAL } from "@/lib/domain/transaction-types";
import styles from "./CategoriesView.module.scss";

const ALL_KINDS: TransactionKind[] = [
  "income",
  "expense",
  "savings",
  "investment",
];

export function CategoriesView({ initial }: { initial: CategoryDTO[] }) {
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [nameHe, setNameHe] = useState("");
  const [iconKey, setIconKey] = useState("circle");
  const [color, setColor] = useState("#94A3B8");
  const [kinds, setKinds] = useState<TransactionKind[]>(["expense"]);

  const openCreate = () => {
    setEditing(null);
    setNameHe("");
    setIconKey("circle");
    setColor("#94A3B8");
    setKinds(["expense"]);
    setError(null);
    setEditorOpen(true);
  };

  const openEdit = (c: CategoryDTO) => {
    setEditing(c);
    setNameHe(c.nameHe);
    setIconKey(c.iconKey);
    setColor(c.color);
    setKinds(c.kinds);
    setError(null);
    setEditorOpen(true);
  };

  const toggleKind = (k: TransactionKind) => {
    setKinds((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k],
    );
  };

  const save = () => {
    const formData = new FormData();
    formData.set("nameHe", nameHe);
    formData.set("iconKey", iconKey);
    formData.set("color", color);
    kinds.forEach((k) => formData.append("kinds", k));

    startTransition(async () => {
      const result = editing
        ? await updateCategoryAction(editing.id, formData)
        : await createCategoryAction(formData);
      if (!result.ok) {
        setError(result.errorHe);
        return;
      }
      setEditorOpen(false);
      router.refresh();
    });
  };

  const archive = (id: string) => {
    startTransition(async () => {
      await archiveCategoryAction(id);
      router.refresh();
    });
  };

  return (
    <div className={styles.page}>
      <PageHeading
        title="קטגוריות"
        description="ניהול קטגוריות להכנסות, הוצאות, חיסכון והשקעות."
        actions={
          <Button variant="primary" size="sm" onClick={openCreate}>
            קטגוריה חדשה
          </Button>
        }
      />

      <ul className={styles.list}>
        {initial.map((c) => (
          <li
            key={c.id}
            className={[styles.item, c.archived ? styles.archived : ""].join(" ")}
          >
            <span className={styles.dot} style={{ background: c.color }} />
            <div className={styles.itemText}>
              <strong>{c.nameHe}</strong>
              <span>
                {c.kinds.map((k) => TRANSACTION_KIND_LABELS_PLURAL[k]).join(" · ")}
              </span>
            </div>
            <div className={styles.itemActions}>
              {!c.archived ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                    עריכה
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => archive(c.id)}>
                    ארכיון
                  </Button>
                </>
              ) : (
                <span className={styles.archivedLabel}>בארכיון</span>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "עריכת קטגוריה" : "קטגוריה חדשה"}
        footer={
          <CategoryDialogFooter pending={pending} onSave={save} onClose={() => setEditorOpen(false)} />
        }
      >
        {error ? <p className={styles.error}>{error}</p> : null}
        <Input label="שם" value={nameHe} onChange={(e) => setNameHe(e.target.value)} />
        <Input label="אייקון (מזהה)" value={iconKey} onChange={(e) => setIconKey(e.target.value)} />
        <Input label="צבע" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <fieldset className={styles.kinds}>
          <legend>סוגי תנועה</legend>
          {ALL_KINDS.map((k) => (
            <label key={k} className={styles.kindLabel}>
              <input
                type="checkbox"
                checked={kinds.includes(k)}
                onChange={() => toggleKind(k)}
              />
              {TRANSACTION_KIND_LABELS_PLURAL[k]}
            </label>
          ))}
        </fieldset>
      </Dialog>
    </div>
  );
}

function CategoryDialogFooter({
  pending,
  onSave,
  onClose,
}: {
  pending: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div className={styles.dialogFooter}>
      <Button variant="ghost" onClick={onClose} disabled={pending}>
        ביטול
      </Button>
      <Button variant="primary" onClick={onSave} disabled={pending}>
        {pending ? "שומר…" : "שמירה"}
      </Button>
    </div>
  );
}