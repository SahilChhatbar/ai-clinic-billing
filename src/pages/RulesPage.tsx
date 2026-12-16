import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { getLearnedRules } from "../api/mock-api";
import type { LearnedRule, RuleStatus } from "../api/mock-api";
import { Dialog } from "../components/Dialog";
import { useBillingContext } from "../hooks/useBillingActions";
import {
  formatConfidence,
  formatDate,
  translateCorrectedBy,
  translateErrorCode,
  translateRuleText,
} from "../i18n";
import { RULES_QUERY_KEY } from "../lib/queryClient";

function RuleStatusBadge({ status }: { status: RuleStatus }) {
  const { t } = useTranslation();

  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>{t("status.confirmed")}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
      <span>{t("status.suggested")}</span>
    </span>
  );
}

function RulesSkeleton() {
  const { t } = useTranslation();
  return (
    <div aria-label={t("rules.loadingAria")} role="status" className="space-y-4">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-5 w-24 rounded bg-slate-200" />
            <div className="h-5 w-20 rounded bg-slate-200" />
          </div>
          <div className="mt-3 h-5 w-3/4 rounded bg-slate-200" />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="h-4 rounded bg-slate-200" />
            <div className="h-4 rounded bg-slate-200" />
            <div className="h-4 rounded bg-slate-200" />
            <div className="h-4 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RulesPage() {
  const { t } = useTranslation();
  const {
    busyActions,
    ruleFailures,
    ruleNotice,
    dismissRuleNotice,
    clearRuleFailure,
    runConfirmRule,
    runRemoveRule,
    retryRuleFailure,
  } = useBillingContext();

  const [ruleToRemove, setRuleToRemove] = useState<LearnedRule | null>(null);

  const rulesQuery = useQuery({
    queryKey: RULES_QUERY_KEY,
    queryFn: getLearnedRules,
  });

  // Sort suggested rules before confirmed rules, preserving relative order.
  const sortedRules = useMemo(() => {
    const list = rulesQuery.data ?? [];
    return [...list].sort((a, b) => {
      if (a.status === b.status) return 0;
      return a.status === "suggested" ? -1 : 1;
    });
  }, [rulesQuery.data]);

  const suggestedRules = useMemo(
    () => sortedRules.filter((r) => r.status === "suggested"),
    [sortedRules],
  );
  const confirmedRules = useMemo(
    () => sortedRules.filter((r) => r.status === "confirmed"),
    [sortedRules],
  );

  const handleConfirmRemove = async () => {
    if (!ruleToRemove) return;
    const targetId = ruleToRemove.id;
    setRuleToRemove(null);
    await runRemoveRule(targetId);
  };

  const renderRuleCard = (rule: LearnedRule) => {
    const busyAction = busyActions[rule.id];
    const isBusy = Boolean(busyAction);
    const failure = ruleFailures[rule.id];

    return (
      <li
        key={rule.id}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
              {rule.id}
            </span>
            <RuleStatusBadge status={rule.status} />
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {t("rules.confidence", { value: formatConfidence(rule.confidence) })}
            </span>
          </div>

          <span className="text-xs font-medium text-slate-600">
            {t("rules.timesApplied", { count: rule.timesApplied })}
          </span>
        </div>

        <p className="mt-3 text-base font-medium leading-relaxed text-slate-900">
          {translateRuleText(t, rule.id, rule.text)}
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-slate-500">{t("rules.corrections", {
              count: rule.learnedFrom.correctionCount,
              actor: translateCorrectedBy(t, rule.learnedFrom.correctedBy),
            })}</dt>
            <dd className="sr-only">
              {t("rules.corrections", {
                count: rule.learnedFrom.correctionCount,
                actor: translateCorrectedBy(t, rule.learnedFrom.correctedBy),
              })}
            </dd>
          </div>
          <div className="flex justify-between gap-2 sm:block">
            <dt className="text-slate-500">{t("rules.firstObserved")}</dt>
            <dd className="font-medium text-slate-800 sm:mt-0.5">
              {formatDate(rule.learnedFrom.firstSeen)}
            </dd>
          </div>
          <div className="flex justify-between gap-2 sm:block">
            <dt className="text-slate-500">{t("rules.lastObserved")}</dt>
            <dd className="font-medium text-slate-800 sm:mt-0.5">
              {formatDate(rule.learnedFrom.lastSeen)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-slate-500">{t("rules.exampleBills")}</dt>
            <dd className="font-mono font-medium text-slate-800 sm:mt-0.5">
              {rule.learnedFrom.exampleBillIds.join(", ")}
            </dd>
          </div>
        </dl>

        {failure ? (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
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
                  onClick={() => void retryRuleFailure(rule.id)}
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
                onClick={() => clearRuleFailure(rule.id)}
                disabled={isBusy}
                aria-label={t("common.dismiss")}
                className="rounded-lg p-1 text-rose-700 hover:bg-rose-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setRuleToRemove(rule)}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-800 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busyAction === "removeRule" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {busyAction === "removeRule"
                ? t("rules.removingRule")
                : t("rules.removeRule")}
            </span>
          </button>

          {rule.status === "suggested" ? (
            <button
              type="button"
              onClick={() => void runConfirmRule(rule.id)}
              disabled={isBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === "confirmRule" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {busyAction === "confirmRule"
                  ? t("rules.confirmingRule")
                  : t("rules.confirmRule")}
              </span>
            </button>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {t("rules.pageTitle")}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t("rules.pageDescription")}</p>
      </div>

      {ruleNotice ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-800 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <span>
              <strong className="font-semibold">{ruleNotice.itemId}:</strong>{" "}
              {translateErrorCode(t, ruleNotice.code)}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissRuleNotice}
            className="self-end rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:self-auto"
          >
            {t("common.dismiss")}
          </button>
        </div>
      ) : null}

      {rulesQuery.isPending ? (
        <RulesSkeleton />
      ) : rulesQuery.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-2xs"
        >
          <AlertCircle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t("errors.loadRulesTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t("errors.loadRulesDescription")}</p>
          <button
            type="button"
            onClick={() => void rulesQuery.refetch()}
            disabled={rulesQuery.isFetching}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50"
          >
            {rulesQuery.isFetching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{rulesQuery.isFetching ? t("common.retrying") : t("common.retry")}</span>
          </button>
        </div>
      ) : sortedRules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <BookOpenCheck className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t("rules.emptyTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t("rules.emptyDescription")}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {suggestedRules.length > 0 ? (
            <section aria-labelledby="suggested-rules-heading" className="space-y-3">
              <h2
                id="suggested-rules-heading"
                className="text-sm font-semibold uppercase tracking-wide text-slate-600"
              >
                {t("rules.suggestedSection", { count: suggestedRules.length })}
              </h2>
              <ul className="space-y-3">{suggestedRules.map(renderRuleCard)}</ul>
            </section>
          ) : null}

          {confirmedRules.length > 0 ? (
            <section aria-labelledby="confirmed-rules-heading" className="space-y-3">
              <h2
                id="confirmed-rules-heading"
                className="text-sm font-semibold uppercase tracking-wide text-slate-600"
              >
                {t("rules.confirmedSection", { count: confirmedRules.length })}
              </h2>
              <ul className="space-y-3">{confirmedRules.map(renderRuleCard)}</ul>
            </section>
          ) : null}
        </div>
      )}

      <Dialog
        open={Boolean(ruleToRemove)}
        onClose={() => setRuleToRemove(null)}
        title={t("rules.removeConfirmTitle")}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRuleToRemove(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmRemove()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{t("rules.removeConfirmButton")}</span>
            </button>
          </>
        }
      >
        {ruleToRemove ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              {t("rules.removeConfirmBody", { id: ruleToRemove.id })}
            </p>
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-900">
              {translateRuleText(t, ruleToRemove.id, ruleToRemove.text)}
            </p>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
