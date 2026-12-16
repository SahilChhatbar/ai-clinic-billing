import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BookOpenCheck, FileText, Stethoscope } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useBillingActions } from "../../hooks/useBillingActions";

export function Layout() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const actions = useBillingActions();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    [
      "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600",
      isActive
        ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
    ].join(" ");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        {t("app.skipToContent")}
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-slate-900">
                {t("app.clinicName")}
              </p>
              <p className="text-xs text-slate-500">{t("app.subtitle")}</p>
            </div>
          </div>

          <nav aria-label={t("app.nav.label")} className="flex flex-wrap gap-2">
            <NavLink to={{ pathname: "/bills", search }} className={linkClass}>
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("app.nav.bills")}</span>
            </NavLink>
            <NavLink to={{ pathname: "/rules", search }} className={linkClass}>
              <BookOpenCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("app.nav.rules")}</span>
            </NavLink>
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6"
      >
        <Outlet context={actions} />
      </main>
    </div>
  );
}
