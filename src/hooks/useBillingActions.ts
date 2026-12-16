import { useCallback, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MockApiError,
  approveBill,
  approveBills,
  confirmRule,
  editBill,
  rejectBill,
  removeRule,
} from "../api/mock-api";
import type {
  Bill,
  BillLine,
  BulkResult,
  LearnedRule,
  MockApiErrorCode,
} from "../api/mock-api";
import { BILLS_QUERY_KEY, RULES_QUERY_KEY } from "../lib/queryClient";

export type BusyAction =
  | "approve"
  | "reject"
  | "edit"
  | "bulk"
  | "confirmRule"
  | "removeRule";

export interface NormalizedApiError {
  code: MockApiErrorCode | "UNKNOWN";
  retryable: boolean;
  message: string;
}

export interface BillFailure {
  action: "approve" | "reject" | "edit";
  error: NormalizedApiError;
  submittedRejectReason?: string;
  submittedEdit?: { lines: BillLine[]; discount: number };
}

export interface RuleFailure {
  action: "confirmRule" | "removeRule";
  error: NormalizedApiError;
}

export interface BulkFailureItem {
  id: string;
  patientName: string;
  error: NormalizedApiError;
}

export interface PageNotice {
  id: string;
  code: MockApiErrorCode | "UNKNOWN";
  itemId: string;
}

function normalizeError(err: unknown): NormalizedApiError {
  if (err instanceof MockApiError) {
    return {
      code: err.code,
      retryable: err.retryable,
      message: err.message,
    };
  }
  return {
    code: "UNKNOWN",
    retryable: true,
    message: err instanceof Error ? err.message : String(err),
  };
}

export function useBillingActions() {
  const queryClient = useQueryClient();

  // Synchronous concurrency lock preventing duplicate in-flight saves per ID.
  const inFlightRef = useRef<Set<string>>(new Set());
  const [busyActions, setBusyActions] = useState<Record<string, BusyAction>>(
    {},
  );

  // Persistent selections, open panels, drafts, and failures across route changes.
  const [selectedBillIds, setSelectedBillIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedBillIds, setExpandedBillIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [editingBillIds, setEditingBillIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [rejectingBillIds, setRejectingBillIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [draftRejectReasons, setDraftRejectReasons] = useState<
    Record<string, string>
  >({});
  const [draftEdits, setDraftEdits] = useState<
    Record<string, { lines: BillLine[]; discount: number }>
  >({});

  const [billFailures, setBillFailures] = useState<Record<string, BillFailure>>(
    {},
  );
  const [ruleFailures, setRuleFailures] = useState<Record<string, RuleFailure>>(
    {},
  );
  const [bulkFailures, setBulkFailures] = useState<BulkFailureItem[]>([]);
  const [billNotice, setBillNotice] = useState<PageNotice | null>(null);
  const [ruleNotice, setRuleNotice] = useState<PageNotice | null>(null);

  const approveBillMutation = useMutation({
    mutationFn: (id: string) => approveBill(id),
  });

  const rejectBillMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectBill(id, reason),
  });

  const editBillMutation = useMutation({
    mutationFn: ({
      id,
      changes,
    }: {
      id: string;
      changes: { lines: BillLine[]; discount: number };
    }) => editBill(id, changes),
  });

  const approveBillsMutation = useMutation({
    mutationFn: (ids: string[]) => approveBills(ids),
  });

  const confirmRuleMutation = useMutation({
    mutationFn: (id: string) => confirmRule(id),
  });

  const removeRuleMutation = useMutation({
    mutationFn: (id: string) => removeRule(id),
  });

  const reserveIds = useCallback(
    (ids: string[], action: BusyAction): boolean => {
      for (const id of ids) {
        if (inFlightRef.current.has(id)) {
          return false;
        }
      }
      for (const id of ids) {
        inFlightRef.current.add(id);
      }
      setBusyActions((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = action;
        }
        return next;
      });
      return true;
    },
    [],
  );

  const releaseIds = useCallback((ids: string[]) => {
    for (const id of ids) {
      inFlightRef.current.delete(id);
    }
    setBusyActions((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        delete next[id];
      }
      return next;
    });
  }, []);

  const clearBillFailure = useCallback((id: string) => {
    setBillFailures((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const clearRuleFailure = useCallback((id: string) => {
    setRuleFailures((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const removeFromSelection = useCallback((ids: string[]) => {
    setSelectedBillIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of ids) {
        if (next.delete(id)) {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const handleBillError = useCallback(
    (
      id: string,
      action: BillFailure["action"],
      rawError: unknown,
      extra?: {
        submittedRejectReason?: string;
        submittedEdit?: { lines: BillLine[]; discount: number };
      },
    ) => {
      const error = normalizeError(rawError);
      if (error.code === "ALREADY_DECIDED" || error.code === "NOT_FOUND") {
        removeFromSelection([id]);
        setEditingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setRejectingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        clearBillFailure(id);
        setBillNotice({
          id: `${id}-${Date.now()}`,
          code: error.code,
          itemId: id,
        });
        void queryClient.invalidateQueries({ queryKey: BILLS_QUERY_KEY });
        return;
      }
      setBillFailures((prev) => ({
        ...prev,
        [id]: {
          action,
          error,
          submittedRejectReason: extra?.submittedRejectReason,
          submittedEdit: extra?.submittedEdit,
        },
      }));
    },
    [clearBillFailure, queryClient, removeFromSelection],
  );

  const runApproveBill = useCallback(
    async (id: string): Promise<boolean> => {
      if (!reserveIds([id], "approve")) return false;
      try {
        const updated = await approveBillMutation.mutateAsync(id);
        queryClient.setQueryData<Bill[]>(BILLS_QUERY_KEY, (prev) =>
          prev ? prev.map((b) => (b.id === updated.id ? updated : b)) : prev,
        );
        clearBillFailure(id);
        removeFromSelection([id]);
        setEditingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setRejectingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        return true;
      } catch (err) {
        handleBillError(id, "approve", err);
        return false;
      } finally {
        releaseIds([id]);
      }
    },
    [
      approveBillMutation,
      clearBillFailure,
      handleBillError,
      queryClient,
      releaseIds,
      removeFromSelection,
      reserveIds,
    ],
  );

  const runRejectBill = useCallback(
    async (id: string, reason: string): Promise<boolean> => {
      const trimmed = reason.trim();
      if (!reserveIds([id], "reject")) return false;
      try {
        const updated = await rejectBillMutation.mutateAsync({
          id,
          reason: trimmed,
        });
        queryClient.setQueryData<Bill[]>(BILLS_QUERY_KEY, (prev) =>
          prev ? prev.map((b) => (b.id === updated.id ? updated : b)) : prev,
        );
        clearBillFailure(id);
        removeFromSelection([id]);
        setRejectingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setDraftRejectReasons((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        return true;
      } catch (err) {
        setDraftRejectReasons((prev) => ({ ...prev, [id]: reason }));
        handleBillError(id, "reject", err, { submittedRejectReason: reason });
        return false;
      } finally {
        releaseIds([id]);
      }
    },
    [
      clearBillFailure,
      handleBillError,
      queryClient,
      rejectBillMutation,
      releaseIds,
      removeFromSelection,
      reserveIds,
    ],
  );

  const runEditBill = useCallback(
    async (
      id: string,
      changes: { lines: BillLine[]; discount: number },
    ): Promise<boolean> => {
      if (!reserveIds([id], "edit")) return false;
      try {
        const updated = await editBillMutation.mutateAsync({ id, changes });
        queryClient.setQueryData<Bill[]>(BILLS_QUERY_KEY, (prev) =>
          prev ? prev.map((b) => (b.id === updated.id ? updated : b)) : prev,
        );
        clearBillFailure(id);
        setEditingBillIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setDraftEdits((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        return true;
      } catch (err) {
        setDraftEdits((prev) => ({ ...prev, [id]: changes }));
        handleBillError(id, "edit", err, { submittedEdit: changes });
        return false;
      } finally {
        releaseIds([id]);
      }
    },
    [
      clearBillFailure,
      editBillMutation,
      handleBillError,
      queryClient,
      releaseIds,
      reserveIds,
    ],
  );

  const retryBillFailure = useCallback(
    async (id: string): Promise<boolean> => {
      const failure = billFailures[id];
      if (!failure || !failure.error.retryable) return false;
      if (failure.action === "approve") {
        return runApproveBill(id);
      }
      if (failure.action === "reject") {
        return runRejectBill(
          id,
          failure.submittedRejectReason ?? draftRejectReasons[id] ?? "",
        );
      }
      if (failure.action === "edit" && failure.submittedEdit) {
        return runEditBill(id, failure.submittedEdit);
      }
      return false;
    },
    [
      billFailures,
      draftRejectReasons,
      runApproveBill,
      runEditBill,
      runRejectBill,
    ],
  );

  const processBulkResults = useCallback(
    (
      results: BulkResult[],
      priorNonRetryable: BulkFailureItem[],
    ): BulkFailureItem[] => {
      const bills = queryClient.getQueryData<Bill[]>(BILLS_QUERY_KEY) ?? [];
      const billById = new Map(bills.map((b) => [b.id, b]));
      const succeededById = new Map<string, Bill>();
      const succeededIds: string[] = [];
      const newFailures: BulkFailureItem[] = [];
      const invalidIds: string[] = [];
      let needsRefresh = false;

      for (const res of results) {
        if (res.ok === true) {
          succeededById.set(res.id, res.bill);
          succeededIds.push(res.id);
        } else {
          const error = normalizeError(res.error);
          if (error.code === "ALREADY_DECIDED" || error.code === "NOT_FOUND") {
            invalidIds.push(res.id);
            needsRefresh = true;
          }
          newFailures.push({
            id: res.id,
            patientName: billById.get(res.id)?.patient.name ?? res.id,
            error,
          });
        }
      }

      if (succeededById.size > 0) {
        queryClient.setQueryData<Bill[]>(BILLS_QUERY_KEY, (prev) =>
          prev ? prev.map((b) => succeededById.get(b.id) ?? b) : prev,
        );
        removeFromSelection(succeededIds);
        for (const id of succeededIds) {
          clearBillFailure(id);
        }
      }

      if (invalidIds.length > 0) {
        removeFromSelection(invalidIds);
      }

      if (needsRefresh) {
        void queryClient.invalidateQueries({ queryKey: BILLS_QUERY_KEY });
      }

      const combinedFailures = [...priorNonRetryable, ...newFailures];
      setBulkFailures(combinedFailures);
      return combinedFailures;
    },
    [clearBillFailure, queryClient, removeFromSelection],
  );

  const runBulkApprove = useCallback(
    async (
      confirmedIds: string[],
    ): Promise<{
      status: "done" | "invalid_selection";
      validIds: string[];
      failures: BulkFailureItem[];
    }> => {
      const uniqueIds = Array.from(new Set(confirmedIds));
      const bills = queryClient.getQueryData<Bill[]>(BILLS_QUERY_KEY) ?? [];
      const billById = new Map(bills.map((b) => [b.id, b]));

      const validIds = uniqueIds.filter((id) => {
        const bill = billById.get(id);
        return (
          bill !== undefined &&
          bill.status === "pending" &&
          !inFlightRef.current.has(id)
        );
      });

      if (validIds.length !== uniqueIds.length || validIds.length === 0) {
        setSelectedBillIds(new Set(validIds));
        return { status: "invalid_selection", validIds, failures: [] };
      }

      if (!reserveIds(uniqueIds, "bulk")) {
        const stillValid = uniqueIds.filter((id) => {
          const bill = billById.get(id);
          return (
            bill !== undefined &&
            bill.status === "pending" &&
            !inFlightRef.current.has(id)
          );
        });
        setSelectedBillIds(new Set(stillValid));
        return { status: "invalid_selection", validIds: stillValid, failures: [] };
      }

      try {
        const results = await approveBillsMutation.mutateAsync(uniqueIds);
        const failures = processBulkResults(results, []);
        return { status: "done", validIds: uniqueIds, failures };
      } finally {
        releaseIds(uniqueIds);
      }
    },
    [
      approveBillsMutation,
      processBulkResults,
      queryClient,
      releaseIds,
      reserveIds,
    ],
  );

  const retryBulkFailures = useCallback(async (): Promise<BulkFailureItem[]> => {
    const nonRetryable = bulkFailures.filter((item) => !item.error.retryable);
    const retryableItems = bulkFailures.filter((item) => item.error.retryable);
    if (retryableItems.length === 0) return bulkFailures;

    const bills = queryClient.getQueryData<Bill[]>(BILLS_QUERY_KEY) ?? [];
    const billById = new Map(bills.map((b) => [b.id, b]));

    const eligibleIds: string[] = [];
    const newlyInvalid: BulkFailureItem[] = [];

    for (const item of retryableItems) {
      const b = billById.get(item.id);
      if (!b) {
        newlyInvalid.push({
          ...item,
          error: { code: "NOT_FOUND", retryable: false, message: "" },
        });
      } else if (b.status !== "pending") {
        newlyInvalid.push({
          ...item,
          error: { code: "ALREADY_DECIDED", retryable: false, message: "" },
        });
      } else if (!inFlightRef.current.has(item.id)) {
        eligibleIds.push(item.id);
      }
    }

    if (eligibleIds.length === 0) {
      const remaining = [...nonRetryable, ...newlyInvalid];
      setBulkFailures(remaining);
      return remaining;
    }

    if (!reserveIds(eligibleIds, "bulk")) {
      return bulkFailures;
    }

    try {
      const results = await approveBillsMutation.mutateAsync(eligibleIds);
      return processBulkResults(results, [...nonRetryable, ...newlyInvalid]);
    } finally {
      releaseIds(eligibleIds);
    }
  }, [
    approveBillsMutation,
    bulkFailures,
    processBulkResults,
    queryClient,
    releaseIds,
    reserveIds,
  ]);

  const dismissBulkFailures = useCallback(() => {
    setBulkFailures([]);
  }, []);

  const runConfirmRule = useCallback(
    async (id: string): Promise<boolean> => {
      if (!reserveIds([id], "confirmRule")) return false;
      try {
        const updated = await confirmRuleMutation.mutateAsync(id);
        queryClient.setQueryData<LearnedRule[]>(RULES_QUERY_KEY, (prev) =>
          prev ? prev.map((r) => (r.id === updated.id ? updated : r)) : prev,
        );
        clearRuleFailure(id);
        return true;
      } catch (err) {
        const error = normalizeError(err);
        if (error.code === "NOT_FOUND") {
          clearRuleFailure(id);
          setRuleNotice({
            id: `${id}-${Date.now()}`,
            code: error.code,
            itemId: id,
          });
          void queryClient.invalidateQueries({ queryKey: RULES_QUERY_KEY });
        } else {
          setRuleFailures((prev) => ({
            ...prev,
            [id]: { action: "confirmRule", error },
          }));
        }
        return false;
      } finally {
        releaseIds([id]);
      }
    },
    [
      clearRuleFailure,
      confirmRuleMutation,
      queryClient,
      releaseIds,
      reserveIds,
    ],
  );

  const runRemoveRule = useCallback(
    async (id: string): Promise<boolean> => {
      if (!reserveIds([id], "removeRule")) return false;
      try {
        await removeRuleMutation.mutateAsync(id);
        queryClient.setQueryData<LearnedRule[]>(RULES_QUERY_KEY, (prev) =>
          prev ? prev.filter((r) => r.id !== id) : prev,
        );
        clearRuleFailure(id);
        return true;
      } catch (err) {
        const error = normalizeError(err);
        if (error.code === "NOT_FOUND") {
          clearRuleFailure(id);
          setRuleNotice({
            id: `${id}-${Date.now()}`,
            code: error.code,
            itemId: id,
          });
          void queryClient.invalidateQueries({ queryKey: RULES_QUERY_KEY });
        } else {
          setRuleFailures((prev) => ({
            ...prev,
            [id]: { action: "removeRule", error },
          }));
        }
        return false;
      } finally {
        releaseIds([id]);
      }
    },
    [clearRuleFailure, queryClient, releaseIds, removeRuleMutation, reserveIds],
  );

  const retryRuleFailure = useCallback(
    async (id: string): Promise<boolean> => {
      const failure = ruleFailures[id];
      if (!failure || !failure.error.retryable) return false;
      if (failure.action === "confirmRule") {
        return runConfirmRule(id);
      }
      return runRemoveRule(id);
    },
    [ruleFailures, runConfirmRule, runRemoveRule],
  );

  const toggleBillSelection = useCallback((id: string) => {
    setSelectedBillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const setSelection = useCallback((ids: string[]) => {
    setSelectedBillIds(new Set(ids));
  }, []);

  const toggleBillExpanded = useCallback((id: string) => {
    setExpandedBillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const openRejectForm = useCallback((id: string) => {
    setExpandedBillIds((prev) => new Set(prev).add(id));
    setEditingBillIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setRejectingBillIds((prev) => new Set(prev).add(id));
  }, []);

  const closeRejectForm = useCallback(
    (id: string) => {
      setRejectingBillIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setDraftRejectReasons((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      clearBillFailure(id);
    },
    [clearBillFailure],
  );

  const setDraftRejectReason = useCallback((id: string, reason: string) => {
    setDraftRejectReasons((prev) => ({ ...prev, [id]: reason }));
  }, []);

  const openEditForm = useCallback((id: string) => {
    setExpandedBillIds((prev) => new Set(prev).add(id));
    setRejectingBillIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setEditingBillIds((prev) => new Set(prev).add(id));
  }, []);

  const closeEditForm = useCallback(
    (id: string) => {
      setEditingBillIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setDraftEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      clearBillFailure(id);
    },
    [clearBillFailure],
  );

  const setDraftEdit = useCallback(
    (id: string, edit: { lines: BillLine[]; discount: number }) => {
      setDraftEdits((prev) => ({ ...prev, [id]: edit }));
    },
    [],
  );

  return {
    busyActions,
    selectedBillIds,
    expandedBillIds,
    editingBillIds,
    rejectingBillIds,
    draftRejectReasons,
    draftEdits,
    billFailures,
    ruleFailures,
    bulkFailures,
    billNotice,
    ruleNotice,
    dismissBillNotice: () => setBillNotice(null),
    dismissRuleNotice: () => setRuleNotice(null),
    toggleBillSelection,
    setSelection,
    toggleBillExpanded,
    openRejectForm,
    closeRejectForm,
    setDraftRejectReason,
    openEditForm,
    closeEditForm,
    setDraftEdit,
    clearBillFailure,
    clearRuleFailure,
    runApproveBill,
    runRejectBill,
    runEditBill,
    retryBillFailure,
    runBulkApprove,
    retryBulkFailures,
    dismissBulkFailures,
    runConfirmRule,
    runRemoveRule,
    retryRuleFailure,
  };
}

export type BillingActionsContext = ReturnType<typeof useBillingActions>;

export function useBillingContext(): BillingActionsContext {
  return useOutletContext<BillingActionsContext>();
}
