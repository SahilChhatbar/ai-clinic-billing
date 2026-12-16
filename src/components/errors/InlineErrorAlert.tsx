import { AlertCircle, Loader2, RotateCcw, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface InlineErrorAlertProps {
  message: string;
  retryable?: boolean;
  isBusy?: boolean;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function InlineErrorAlert({
  message,
  retryable = false,
  isBusy = false,
  onRetry,
  onDismiss,
  className = "",
}: InlineErrorAlertProps) {
  const { t } = useTranslation();
  const showRetry = retryable && Boolean(onRetry);
  const showActions = showRetry || Boolean(onDismiss);

  return (
    <div
      role="alert"
      className={[
        "flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex items-start gap-2">
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
          aria-hidden="true"
        />
        <span>{message}</span>
      </div>

      {showActions ? (
        <div className="flex items-center gap-2">
          {showRetry && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={isBusy}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isBusy ? t("common.retrying") : t("common.retry")}</span>
            </button>
          ) : null}

          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              disabled={isBusy}
              aria-label={t("common.dismiss")}
              className="rounded-lg p-1 text-rose-700 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
