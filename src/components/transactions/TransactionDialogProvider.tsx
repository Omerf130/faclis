"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { TransactionKind } from "@/lib/domain/transaction-types";
import { TransactionFormDialog } from "@/components/transactions/TransactionFormDialog";
import type { TransactionRow } from "@/app/actions/transactions";

type OpenCreateOptions = { defaultKind?: TransactionKind };

type TxDialogContextValue = {
  openCreate: (options?: OpenCreateOptions) => void;
  openEdit: (row: TransactionRow) => void;
};

const TxDialogContext = createContext<TxDialogContextValue | null>(null);

export function TransactionDialogProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [mode, setMode] = useState<"closed" | "create" | "edit">("closed");
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [defaultKind, setDefaultKind] = useState<TransactionKind>("expense");

  const close = useCallback(() => {
    setMode("closed");
    setEditing(null);
  }, []);

  const onSuccess = useCallback(() => {
    close();
    router.refresh();
  }, [close, router]);

  const value = useMemo(
    () => ({
      openCreate: (options?: OpenCreateOptions) => {
        setDefaultKind(options?.defaultKind ?? "expense");
        setEditing(null);
        setMode("create");
      },
      openEdit: (row: TransactionRow) => {
        setEditing(row);
        setMode("edit");
      },
    }),
    [],
  );

  return (
    <TxDialogContext.Provider value={value}>
      {children}
      <TransactionFormDialog
        open={mode !== "closed"}
        mode={mode === "edit" ? "edit" : "create"}
        initial={editing}
        defaultKind={defaultKind}
        onClose={close}
        onSuccess={onSuccess}
      />
    </TxDialogContext.Provider>
  );
}

export function useTransactionDialog(): TxDialogContextValue {
  const ctx = useContext(TxDialogContext);
  if (!ctx) {
    throw new Error("useTransactionDialog must be used within TransactionDialogProvider");
  }
  return ctx;
}