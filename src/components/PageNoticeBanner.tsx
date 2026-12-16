import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";

interface PageNoticeBannerProps {
  itemId: string;
  message: string;
  onDismiss: () => void;
}

export function PageNoticeBanner({
  itemId,
  message,
  onDismiss,
}: PageNoticeBannerProps) {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-800 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
        <span>
          <strong className="font-semibold">{itemId}:</strong> {message}
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="self-end rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:self-auto"
      >
        {t("common.dismiss")}
      </button>
    </div>
  );
}
