import { useTranslation } from "react-i18next";

export function RuleSkeleton() {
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
