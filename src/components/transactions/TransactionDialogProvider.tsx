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

export type AllocateFromWeekOptions = {
  weekSundayISO: string;
  maxAgorot: number;
};

export type OpenCreateOptions = {
  defaultKind?: TransactionKind;
  allocateFromWeek?: AllocateFromWeekOptions;
  effectiveDateISO?: string;
  weeklyBudgetEnabled?: boolean;
  weeklyBudgetWeekSunday?: string;
  /** Stable key for remainder allocation idempotency (one per dialog open). */
  allocateIdempotencyKey?: string;
};

type TxDialogContextValue = {
  openCreate: (options?: OpenCreateOptions) => void;
  openEdit: (row: TransactionRow) => void;
};

const TxDialogContext = createContext<TxDialogContextValue | null>(null);
const FinancialUiDeferralContext = createContext(false);

export function TransactionDialogProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [mode, setMode] = useState<"closed" | "create" | "edit">("closed");
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [defaultKind, setDefaultKind] = useState<TransactionKind>("expense");
  const [createOptions, setCreateOptions] = useState<OpenCreateOptions | null>(
    null,
  );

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
        const base = options ?? {};
        if (base.allocateFromWeek && !base.allocateIdempotencyKey) {
          base.allocateIdempotencyKey =
            globalThis.crypto?.randomUUID?.() ?? `alloc_${Date.now()}`;
        }
        setDefaultKind(base.defaultKind ?? "expense");
        setCreateOptions(base);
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

  const deferUpdates = mode !== "closed";

  return (
    <FinancialUiDeferralContext.Provider value={deferUpdates}>
      <TxDialogContext.Provider value={value}>
        {children}
        <TransactionFormDialog
        open={mode !== "closed"}
        mode={mode === "edit" ? "edit" : "create"}
        initial={editing}
        defaultKind={defaultKind}
        createOptions={mode === "create" ? createOptions : null}
        onClose={close}
        onSuccess={onSuccess}
        />
      </TxDialogContext.Provider>
    </FinancialUiDeferralContext.Provider>
  );
}

/** True while a transaction create/edit dialog is open — defer update prompts. */
export function useOptionalFinancialUiDeferral(): boolean {
  return useContext(FinancialUiDeferralContext);
}

export function useTransactionDialog(): TxDialogContextValue {
  const ctx = useContext(TxDialogContext);
  if (!ctx) {
    throw new Error("useTransactionDialog must be used within TransactionDialogProvider");
  }
  return ctx;
}