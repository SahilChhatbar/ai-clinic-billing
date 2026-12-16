import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileWarning,
  IndianRupee,
  Info,
  Loader2,
  Pencil,
  PhoneOff,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { getTodaysBills } from "../api/mock-api";
import type { Bill, BillStatus, RiskFlag } from "../api/mock-api";
import { BillEditor } from "../components/BillEditor";
import { Dialog } from "../components/Dialog";
import { useBillingContext } from "../hooks/useBillingActions";
import {
  formatConfidence,
  formatDate,
  formatDateTime,
  formatInr,
  translateAiSummary,
  translateErrorCode,
  translateServiceDescription,
} from "../i18n";
import { BILLS_QUERY_KEY } from "../lib/queryClient";

type BillFilter = "pending" | "all";

function RiskFlagBadge({ flag }: { flag: RiskFlag }) {
  const { t } = useTranslation();

  const iconMap: Record<RiskFlag, typeof AlertTriangle> = {
    high_amount: IndianRupee,
    possible_duplicate: Copy,
    low_confidence: AlertTriangle,
    suggested_rule_used: Sparkles,
    missing_info: FileWarning,
  };

  const Icon = iconMap[flag];

  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
      <Icon className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
      <span>{t(`riskFlags.${flag}`)}</span>
    </span>
  );
}

function StatusBadge({ status }: { status: BillStatus }) {
  const { t } = useTranslation();

  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>{t("status.approved")}</span>
      </span>
    );
  }

  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-900">
        <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-700" aria-hidden="true" />
        <span>{t("status.rejected")}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
      <span>{t("status.pending")}</span>
    </span>
  );
}

function BillsSkeleton() {
  const { t } = useTranslation();
  return (
    <div aria-label={t("bills.loadingAria")} role="status" className="space-y-3">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="h-5 w-44 rounded bg-slate-200" />
            <div className="h-4 w-24 rounded bg-slate-200" />
            <div className="h-4 w-20 rounded bg-slate-200" />
            <div className="h-6 w-32 rounded bg-slate-200" />
            <div className="h-8 w-28 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BillsPage() {
  const { t } = useTranslation();
  const {
    busyActions,
    selectedBillIds,
    expandedBillIds,
    editingBillIds,
    rejectingBillIds,
    draftRejectReasons,
    draftEdits,
    billFailures,
    bulkFailures,
    billNotice,
    dismissBillNotice,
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
    runApproveBill,
    runRejectBill,
    runEditBill,
    retryBillFailure,
    runBulkApprove,
    retryBulkFailures,
    dismissBulkFailures,
  } = useBillingContext();

  const [filter, setFilter] = useState<BillFilter>("pending");
  const [rejectValidationErrors, setRejectValidationErrors] = useState<Record<string, string>>({});
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkDialogFailuresMode, setBulkDialogFailuresMode] = useState(false);
  const [bulkSelectionNotice, setBulkSelectionNotice] = useState(false);

  const billsQuery = useQuery({
    queryKey: BILLS_QUERY_KEY,
    queryFn: getTodaysBills,
  });

  const bills = useMemo(() => billsQuery.data ?? [], [billsQuery.data]);
  const pendingBills = useMemo(
    () => bills.filter((b) => b.status === "pending"),
    [bills],
  );
  const pendingCount = pendingBills.length;

  const visibleBills = useMemo(() => {
    if (filter === "pending") return pendingBills;
    return bills;
  }, [bills, filter, pendingBills]);

  const selectedPendingBills = useMemo(
    () => pendingBills.filter((b) => selectedBillIds.has(b.id)),
    [pendingBills, selectedBillIds],
  );

  const selectedCombinedTotal = useMemo(
    () => selectedPendingBills.reduce((sum, b) => sum + b.total, 0),
    [selectedPendingBills],
  );

  const selectedFlaggedCount = useMemo(
    () => selectedPendingBills.filter((b) => b.ai.riskFlags.length > 0).length,
    [selectedPendingBills],
  );

  const allPendingSelected =
    pendingBills.length > 0 &&
    pendingBills.every((b) => selectedBillIds.has(b.id));

  const retryableBulkFailures = useMemo(
    () => bulkFailures.filter((item) => item.error.retryable),
    [bulkFailures],
  );

  const isBulkConfirming = selectedPendingBills.some(
    (b) => busyActions[b.id] === "bulk",
  );
  const isBulkRetrying = retryableBulkFailures.some(
    (item) => Boolean(busyActions[item.id]),
  );

  const handleToggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelection([]);
    } else {
      setSelection(pendingBills.map((b) => b.id));
    }
  };

  const handleOpenBulkDialog = () => {
    setBulkSelectionNotice(false);
    setBulkDialogFailuresMode(false);
    setBulkDialogOpen(true);
  };

  const handleConfirmBulkApprove = async () => {
    const ids = selectedPendingBills.map((b) => b.id);
    const result = await runBulkApprove(ids);
    if (result.status === "invalid_selection") {
      if (result.validIds.length === 0) {
        setBulkDialogOpen(false);
        setBulkSelectionNotice(false);
      } else {
        setBulkSelectionNotice(true);
      }
      return;
    }
    setBulkSelectionNotice(false);
    if (result.failures.length > 0) {
      setBulkDialogFailuresMode(true);
      return;
    }
    setBulkDialogOpen(false);
    setBulkDialogFailuresMode(false);
  };

  const handleRetryBulkInDialog = async () => {
    const remaining = await retryBulkFailures();
    if (remaining.length === 0) {
      setBulkDialogOpen(false);
      setBulkDialogFailuresMode(false);
    }
  };

  const handleRejectSubmit = async (billId: string) => {
    const reason = draftRejectReasons[billId] ?? "";
    if (!reason.trim()) {
      setRejectValidationErrors((prev) => ({
        ...prev,
        [billId]: t("bills.actions.rejectReasonRequired"),
      }));
      return;
    }
    setRejectValidationErrors((prev) => {
      if (!(billId in prev)) return prev;
      const next = { ...prev };
      delete next[billId];
      return next;
    });
    await runRejectBill(billId, reason);
  };

  return (
    <div className="space-y-5">
      {/* Page header & Pending/All filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t("bills.pageTitle")}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t("bills.pageDescription")}</p>
        </div>

        <div
          role="group"
          aria-label={t("bills.filterLabel")}
          className="inline-flex w-full rounded-xl border border-slate-200 bg-white p-1 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => setFilter("pending")}
            aria-pressed={filter === "pending"}
            className={[
              "flex-1 rounded-lg px-3.5 py-2 text-sm font-medium transition sm:flex-none",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600",
              filter === "pending"
                ? "bg-teal-600 text-white shadow-2xs"
                : "text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {t("bills.filters.pending", { count: pendingCount })}
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            aria-pressed={filter === "all"}
            className={[
              "flex-1 rounded-lg px-3.5 py-2 text-sm font-medium transition sm:flex-none",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600",
              filter === "all"
                ? "bg-teal-600 text-white shadow-2xs"
                : "text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {t("bills.filters.all", { count: bills.length })}
          </button>
        </div>
      </div>

      {/* Transient list notice (e.g. ALREADY_DECIDED or NOT_FOUND refresh) */}
      {billNotice ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-800 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <span>
              <strong className="font-semibold">{billNotice.itemId}:</strong>{" "}
              {translateErrorCode(t, billNotice.code)}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissBillNotice}
            className="self-end rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:self-auto"
          >
            {t("common.dismiss")}
          </button>
        </div>
      ) : null}

      {/* Persistent bulk failure summary */}
      {bulkFailures.length > 0 ? (
        <section
          aria-live="polite"
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-950"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-rose-950">
                  {t("bills.bulk.failuresTitle", { count: bulkFailures.length })}
                </h2>
                <p className="mt-0.5 text-xs text-rose-900">
                  {t("bills.bulk.failuresDescription")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {retryableBulkFailures.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void retryBulkFailures()}
                  disabled={isBulkRetrying}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBulkRetrying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isBulkRetrying
                      ? t("bills.bulk.retryingFailed")
                      : t("bills.bulk.retryFailed", {
                          count: retryableBulkFailures.length,
                        })}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={dismissBulkFailures}
                disabled={isBulkRetrying}
                className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("common.dismiss")}
              </button>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {bulkFailures.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900">{item.id}</span>
                  <span className="font-medium text-slate-800">{item.patientName}</span>
                  {!item.error.retryable ? (
                    <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {t("bills.bulk.nonRetryableNote")}
                    </span>
                  ) : null}
                </div>
                <span className="text-rose-800">
                  {translateErrorCode(t, item.error.code)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Bulk selection & approve toolbar */}
      {pendingBills.length > 0 ? (
        <div
          className={[
            "flex flex-col gap-3 rounded-xl border px-4 py-3 transition sm:flex-row sm:items-center sm:justify-between",
            selectedPendingBills.length > 0
              ? "sticky top-2 z-20 border-teal-300 bg-teal-50 shadow-sm"
              : "border-slate-200 bg-white",
          ].join(" ")}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={allPendingSelected}
                disabled={isBulkConfirming}
                onChange={handleToggleSelectAllPending}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span>{t("bills.selectAllPending", { count: pendingCount })}</span>
            </label>

            {selectedPendingBills.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-teal-950">
                  {t("bills.bulk.selectedCount", {
                    count: selectedPendingBills.length,
                  })}
                </span>
                <span className="font-medium text-teal-900 tabular-nums">
                  {t("bills.bulk.combinedTotal", {
                    total: formatInr(selectedCombinedTotal),
                  })}
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                {t("bills.bulk.selectPrompt")}
              </span>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {selectedPendingBills.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelection([])}
                disabled={isBulkConfirming}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("bills.bulk.clearSelection")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleOpenBulkDialog}
              disabled={selectedPendingBills.length === 0 || isBulkConfirming}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>
                {selectedPendingBills.length > 0
                  ? `${t("bills.bulk.approveSelected")} (${selectedPendingBills.length})`
                  : t("bills.bulk.approveSelected")}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Main list states */}
      {billsQuery.isPending ? (
        <BillsSkeleton />
      ) : billsQuery.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-2xs"
        >
          <AlertCircle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t("errors.loadBillsTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t("errors.loadBillsDescription")}</p>
          <button
            type="button"
            onClick={() => void billsQuery.refetch()}
            disabled={billsQuery.isFetching}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50"
          >
            {billsQuery.isFetching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{billsQuery.isFetching ? t("common.retrying") : t("common.retry")}</span>
          </button>
        </div>
      ) : bills.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t("bills.emptyDayTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t("bills.emptyDayDescription")}</p>
        </div>
      ) : visibleBills.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-teal-600" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t("bills.allReviewedTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t("bills.allReviewedDescription")}</p>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            {t("bills.viewAllAction")}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Laptop column header */}
          <div className="hidden rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 lg:grid lg:grid-cols-[24px_minmax(0,1.4fr)_84px_96px_96px_minmax(0,1.5fr)_100px_172px] lg:items-center lg:gap-3">
            <div className="flex items-center justify-center">
              {pendingBills.length > 0 ? (
                <input
                  type="checkbox"
                  checked={allPendingSelected}
                  onChange={handleToggleSelectAllPending}
                  aria-label={t("bills.selectAllPending", { count: pendingCount })}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
              ) : null}
            </div>
            <div>{t("bills.columns.patient")}</div>
            <div>{t("bills.columns.billId")}</div>
            <div>{t("bills.columns.amount")}</div>
            <div>{t("bills.columns.confidence")}</div>
            <div>{t("bills.columns.warnings")}</div>
            <div>{t("bills.columns.status")}</div>
            <div className="text-right">{t("bills.details.itemizedCharges")}</div>
          </div>

          {/* Bill rows */}
          <ul className="space-y-3">
            {visibleBills.map((bill: Bill) => {
              const isPending = bill.status === "pending";
              const busyAction = busyActions[bill.id];
              const isBusy = Boolean(busyAction);
              const isSelected = selectedBillIds.has(bill.id);
              const isExpanded = expandedBillIds.has(bill.id);
              const isEditing = isPending && editingBillIds.has(bill.id);
              const isRejecting = isPending && rejectingBillIds.has(bill.id);
              const failure = billFailures[bill.id];
              const subtotal = bill.lines.reduce(
                (sum, l) => sum + l.quantity * l.unitPrice,
                0,
              );

              return (
                <li
                  key={bill.id}
                  className={[
                    "rounded-xl border bg-white transition",
                    isSelected
                      ? "border-teal-400 ring-1 ring-teal-200"
                      : "border-slate-200",
                  ].join(" ")}
                >
                  {/* Summary row: vertical stacking on phone, aligned grid on laptop */}
                  <div className="flex flex-col gap-3 p-4 lg:grid lg:grid-cols-[24px_minmax(0,1.4fr)_84px_96px_96px_minmax(0,1.5fr)_100px_172px] lg:items-center lg:gap-3">
                    {/* Mobile top bar (checkbox + patient + status); unwrapped on laptop via lg:contents */}
                    <div className="flex items-start justify-between gap-3 lg:contents">
                      <div className="flex min-w-0 items-start gap-3 lg:contents">
                        <div className="pt-0.5 lg:order-1 lg:flex lg:items-center lg:justify-center lg:pt-0">
                          {isPending ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={isBusy}
                              onChange={() => toggleBillSelection(bill.id)}
                              aria-label={t("bills.selectBillAria", {
                                id: bill.id,
                                patient: bill.patient.name,
                              })}
                              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          ) : (
                            <span className="hidden h-4 w-4 lg:inline-block" aria-hidden="true" />
                          )}
                        </div>

                        <div className="min-w-0 lg:order-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {bill.patient.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {t("bills.patientAge", { age: bill.patient.age })}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 lg:order-7">
                        <StatusBadge status={bill.status} />
                      </div>
                    </div>

                    {/* Stacked vertical metadata on phone; individual aligned columns on laptop */}
                    <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-sm lg:contents lg:border-0 lg:pt-0">
                      <div className="flex items-center justify-between lg:order-3 lg:block">
                        <span className="text-xs font-medium text-slate-500 lg:hidden">
                          {t("bills.columns.billId")}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700 lg:text-sm">
                          {bill.id}
                        </span>
                      </div>

                      <div className="flex items-center justify-between lg:order-4 lg:block">
                        <span className="text-xs font-medium text-slate-500 lg:hidden">
                          {t("bills.columns.amount")}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          {formatInr(bill.total)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between lg:order-5 lg:block">
                        <span className="text-xs font-medium text-slate-500 lg:hidden">
                          {t("bills.columns.confidence")}
                        </span>
                        <span className="text-sm font-medium tabular-nums text-slate-700">
                          {formatConfidence(bill.ai.confidence)}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1 lg:order-6">
                        <span className="text-xs font-medium text-slate-500 lg:hidden">
                          {t("bills.columns.warnings")}
                        </span>
                        {bill.ai.riskFlags.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {bill.ai.riskFlags.map((flag) => (
                              <RiskFlagBadge key={flag} flag={flag} />
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {t("bills.noWarnings")}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 lg:order-8 lg:justify-end lg:pt-0">
                      {isPending ? (
                        <button
                          type="button"
                          onClick={() => void runApproveBill(bill.id)}
                          disabled={isBusy || isEditing || isRejecting}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50 lg:flex-none lg:py-1.5"
                        >
                          {busyAction === "approve" || busyAction === "bulk" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {busyAction === "approve" || busyAction === "bulk"
                              ? t("bills.actions.approving")
                              : t("bills.actions.approve")}
                          </span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => toggleBillExpanded(bill.id)}
                        aria-expanded={isExpanded}
                        aria-label={
                          isExpanded
                            ? t("bills.collapseBillAria", { id: bill.id })
                            : t("bills.expandBillAria", { id: bill.id })
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 lg:flex-none lg:py-1.5"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {isExpanded ? t("common.close") : t("bills.details.itemizedCharges")}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Inline approve failure (visible even when row is collapsed) */}
                  {failure && failure.action === "approve" ? (
                    <div
                      role="alert"
                      className="mx-4 mb-4 flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                          aria-hidden="true"
                        />
                        <span>{translateErrorCode(t, failure.error.code)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {failure.error.retryable ? (
                          <button
                            type="button"
                            onClick={() => void retryBillFailure(bill.id)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isBusy ? t("common.retrying") : t("common.retry")}</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => clearBillFailure(bill.id)}
                          disabled={isBusy}
                          aria-label={t("common.dismiss")}
                          className="rounded-lg p-1 text-rose-700 hover:bg-rose-100"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Expanded review details */}
                  {isExpanded ? (
                    <div className="border-t border-slate-200 bg-slate-50/60 p-4">
                      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                        {/* Patient & Visit info */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            {t("bills.details.patientAndVisit")}
                          </h3>
                          <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.phone")}</dt>
                              <dd className="font-medium text-slate-900">
                                {bill.patient.phone ? (
                                  bill.patient.phone
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-amber-800">
                                    <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{t("bills.details.missingPhone")}</span>
                                  </span>
                                )}
                              </dd>
                            </div>
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.doctor")}</dt>
                              <dd className="font-medium text-slate-900">{bill.doctor}</dd>
                            </div>
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.visitDate")}</dt>
                              <dd className="font-medium text-slate-900">
                                {formatDate(bill.visitDate)}
                              </dd>
                            </div>
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.visitType")}</dt>
                              <dd className="font-medium text-slate-900">
                                {t(`visitTypes.${bill.visitType}`)}
                              </dd>
                            </div>
                            {bill.previousVisitDate ? (
                              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                                <dt className="text-slate-500">
                                  {t("bills.details.previousVisit")}
                                </dt>
                                <dd className="font-medium text-slate-900">
                                  {formatDate(bill.previousVisitDate)}
                                </dd>
                              </div>
                            ) : null}
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.paymentMode")}</dt>
                              <dd className="font-medium text-slate-900">
                                {t(`paymentModes.${bill.paymentMode}`)}
                              </dd>
                            </div>
                            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                              <dt className="text-slate-500">{t("bills.details.updatedAt")}</dt>
                              <dd className="text-slate-700">{formatDateTime(bill.updatedAt)}</dd>
                            </div>
                          </dl>
                        </div>

                        {/* AI explanation & applied rules */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            {t("bills.details.aiExplanation")}
                          </h3>
                          <p className="mt-3 text-sm leading-relaxed text-slate-800">
                            {translateAiSummary(t, bill.id, bill.ai.summary)}
                          </p>
                          <div className="mt-4 border-t border-slate-100 pt-3">
                            <p className="text-xs font-medium text-slate-500">
                              {t("bills.details.appliedRules")}
                            </p>
                            {bill.ai.appliedRuleIds.length > 0 ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {bill.ai.appliedRuleIds.map((ruleId) => (
                                  <span
                                    key={ruleId}
                                    className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-800"
                                  >
                                    {ruleId}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-slate-500">
                                {t("bills.details.noAppliedRules")}
                              </p>
                            )}
                          </div>

                          {bill.status === "rejected" && bill.rejectReason ? (
                            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3">
                              <p className="text-xs font-semibold text-rose-900">
                                {t("bills.details.rejectionReason")}
                              </p>
                              <p className="mt-1 text-sm text-rose-950">{bill.rejectReason}</p>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {/* Itemized charges */}
                      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {t("bills.details.itemizedCharges")}
                        </h3>

                        <ul className="mt-3 divide-y divide-slate-100">
                          {bill.lines.map((line) => (
                            <li
                              key={line.id}
                              className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                            >
                              <span className="font-medium text-slate-900">
                                {translateServiceDescription(t, line.description)}
                              </span>
                              <div className="flex items-center justify-between gap-4 text-slate-600 sm:justify-end">
                                <span className="text-xs tabular-nums">
                                  {line.quantity} × {formatInr(line.unitPrice)}
                                </span>
                                <span className="font-semibold tabular-nums text-slate-900">
                                  {formatInr(line.quantity * line.unitPrice)}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>

                        <dl className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm">
                          <div className="flex justify-between text-slate-600">
                            <dt>{t("bills.details.subtotal")}</dt>
                            <dd className="tabular-nums">{formatInr(subtotal)}</dd>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <dt>{t("bills.details.discount")}</dt>
                            <dd className="tabular-nums">−{formatInr(bill.discount)}</dd>
                          </div>
                          <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900">
                            <dt>{t("bills.details.total")}</dt>
                            <dd className="tabular-nums">{formatInr(bill.total)}</dd>
                          </div>
                        </dl>
                      </div>

                      {/* Pending actions */}
                      {isPending ? (
                        <div className="mt-4">
                          {!isEditing && !isRejecting ? (
                            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                              <button
                                type="button"
                                onClick={() => openRejectForm(bill.id)}
                                disabled={isBusy}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-800 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                                <span>{t("bills.actions.reject")}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditForm(bill.id)}
                                disabled={isBusy}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                                <span>{t("bills.actions.edit")}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void runApproveBill(bill.id)}
                                disabled={isBusy}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {busyAction === "approve" || busyAction === "bulk" ? (
                                  <Loader2
                                    className="h-4 w-4 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                )}
                                <span>
                                  {busyAction === "approve" || busyAction === "bulk"
                                    ? t("bills.actions.approving")
                                    : t("bills.actions.approve")}
                                </span>
                              </button>
                            </div>
                          ) : null}

                          {/* Inline reject form */}
                          {isRejecting ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleRejectSubmit(bill.id);
                              }}
                              className="mt-3 rounded-xl border border-rose-200 bg-white p-4"
                            >
                              <label
                                htmlFor={`reject-reason-${bill.id}`}
                                className="block text-sm font-semibold text-slate-900"
                              >
                                {t("bills.actions.rejectReasonLabel")}
                              </label>
                              <textarea
                                id={`reject-reason-${bill.id}`}
                                rows={2}
                                disabled={isBusy}
                                value={
                                  draftRejectReasons[bill.id] ??
                                  (failure?.action === "reject"
                                    ? failure.submittedRejectReason ?? ""
                                    : "")
                                }
                                onChange={(e) => {
                                  setDraftRejectReason(bill.id, e.target.value);
                                  if (rejectValidationErrors[bill.id]) {
                                    setRejectValidationErrors((prev) => {
                                      const next = { ...prev };
                                      delete next[bill.id];
                                      return next;
                                    });
                                  }
                                }}
                                placeholder={t("bills.actions.rejectReasonPlaceholder")}
                                aria-invalid={Boolean(rejectValidationErrors[bill.id])}
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 disabled:bg-slate-100"
                              />
                              {rejectValidationErrors[bill.id] ? (
                                <p className="mt-1 text-xs text-rose-700">
                                  {rejectValidationErrors[bill.id]}
                                </p>
                              ) : null}

                              {failure?.action === "reject" ? (
                                <div
                                  role="alert"
                                  className="mt-3 flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="flex items-start gap-2">
                                    <AlertCircle
                                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                                      aria-hidden="true"
                                    />
                                    <span>{translateErrorCode(t, failure.error.code)}</span>
                                  </div>
                                  {failure.error.retryable ? (
                                    <button
                                      type="button"
                                      onClick={() => void retryBillFailure(bill.id)}
                                      disabled={isBusy}
                                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {isBusy ? (
                                        <Loader2
                                          className="h-3.5 w-3.5 animate-spin"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                      )}
                                      <span>
                                        {isBusy ? t("common.retrying") : t("common.retry")}
                                      </span>
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}

                              <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectValidationErrors((prev) => {
                                      const next = { ...prev };
                                      delete next[bill.id];
                                      return next;
                                    });
                                    closeRejectForm(bill.id);
                                  }}
                                  disabled={isBusy}
                                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {t("common.cancel")}
                                </button>
                                <button
                                  type="submit"
                                  disabled={isBusy}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {busyAction === "reject" ? (
                                    <Loader2
                                      className="h-4 w-4 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  <span>
                                    {busyAction === "reject"
                                      ? t("bills.actions.rejecting")
                                      : t("bills.actions.confirmReject")}
                                  </span>
                                </button>
                              </div>
                            </form>
                          ) : null}

                          {/* Inline edit form */}
                          {isEditing ? (
                            <BillEditor
                              bill={bill}
                              initialDraft={draftEdits[bill.id]}
                              failure={failure}
                              isBusy={isBusy}
                              onSave={(changes) => runEditBill(bill.id, changes)}
                              onRetry={() => retryBillFailure(bill.id)}
                              onDraftChange={setDraftEdit}
                              onCancel={() => closeEditForm(bill.id)}
                            />
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Bulk approval confirmation / failure-retry dialog */}
      <Dialog
        open={bulkDialogOpen}
        onClose={() => {
          setBulkDialogOpen(false);
          setBulkDialogFailuresMode(false);
          setBulkSelectionNotice(false);
        }}
        title={
          bulkDialogFailuresMode
            ? t("bills.bulk.failuresTitle", { count: bulkFailures.length })
            : t("bills.bulk.confirmTitle")
        }
        disableClose={isBulkConfirming || isBulkRetrying}
        footer={
          bulkDialogFailuresMode ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setBulkDialogOpen(false);
                  setBulkDialogFailuresMode(false);
                }}
                disabled={isBulkRetrying}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("common.close")}
              </button>
              {retryableBulkFailures.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleRetryBulkInDialog()}
                  disabled={isBulkRetrying}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBulkRetrying ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isBulkRetrying
                      ? t("bills.bulk.retryingFailed")
                      : t("bills.bulk.retryFailed", {
                          count: retryableBulkFailures.length,
                        })}
                  </span>
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setBulkDialogOpen(false);
                  setBulkSelectionNotice(false);
                }}
                disabled={isBulkConfirming}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmBulkApprove()}
                disabled={isBulkConfirming || selectedPendingBills.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isBulkConfirming ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isBulkConfirming
                    ? t("bills.bulk.approvingButton")
                    : t("bills.bulk.confirmButton", {
                        count: selectedPendingBills.length,
                      })}
                </span>
              </button>
            </>
          )
        }
      >
        {bulkDialogFailuresMode ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              {t("bills.bulk.failuresDescription")}
            </p>
            <ul className="max-h-64 space-y-2 overflow-y-auto">
              {bulkFailures.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {item.id}
                      </span>
                      <span className="font-medium text-slate-800">
                        {item.patientName}
                      </span>
                    </div>
                    {!item.error.retryable ? (
                      <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {t("bills.bulk.nonRetryableNote")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 flex items-start gap-1.5 text-rose-900">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold">
                        {t("bills.bulk.failureReasonLabel")}
                      </strong>{" "}
                      {translateErrorCode(t, item.error.code)}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-3">
            {bulkSelectionNotice ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span>{t("bills.bulk.selectionChangedNotice")}</span>
              </div>
            ) : null}

            <p className="text-sm text-slate-800">
              {t("bills.bulk.confirmSummary", {
                count: selectedPendingBills.length,
                total: formatInr(selectedCombinedTotal),
              })}
            </p>

            {selectedFlaggedCount > 0 ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span>
                  {t("bills.bulk.confirmFlagged", { count: selectedFlaggedCount })}
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-600">{t("bills.bulk.confirmNoFlags")}</p>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
