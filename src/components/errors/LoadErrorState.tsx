import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";

interface LoadErrorStateProps {
  title: string;
  description: string;
  isFetching: boolean;
  onRetry: () => void;
}

export function LoadErrorState({
  title,
  description,
  isFetching,
  onRetry,
}: LoadErrorStateProps) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-2xs"
    >
      <AlertCircle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
      <h2 className="mt-3 text-base font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={isFetching}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50"
      >
        {isFetching ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isFetching ? t("common.retrying") : t("common.retry")}</span>
      </button>
    </div>
  );
}
