import { useEffect } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { AlertCircle, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Bill, BillLine } from "../api/mock-api";
import type { BillFailure } from "../hooks/useBillingActions";
import { formatInr, translateErrorCode } from "../i18n";

interface EditableLine {
  lineId: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

interface BillEditorFormValues {
  lines: EditableLine[];
  discount: number;
}

interface BillEditorProps {
  bill: Bill;
  initialDraft?: { lines: BillLine[]; discount: number };
  failure?: BillFailure;
  isBusy: boolean;
  onSave: (changes: { lines: BillLine[]; discount: number }) => Promise<boolean>;
  onRetry?: () => Promise<boolean>;
  onDraftChange: (id: string, draft: { lines: BillLine[]; discount: number }) => void;
  onCancel: () => void;
}

function makeUniqueLineId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `L-new-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `L-new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function toFormValues(source: { lines: BillLine[]; discount: number }): BillEditorFormValues {
  return {
    lines: source.lines.map((l) => ({
      lineId: l.id,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
    })),
    discount: source.discount,
  };
}

function toApiPayload(values: BillEditorFormValues): { lines: BillLine[]; discount: number } {
  return {
    lines: values.lines.map((l) => ({
      id: l.lineId,
      description: l.description.trim(),
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
    })),
    discount: Number(values.discount),
  };
}

function computeSubtotal(lines: Array<{ quantity?: number; unitPrice?: number }> | undefined): number {
  if (!lines) return 0;
  return lines.reduce((sum, item) => {
    const qty = Number(item?.quantity);
    const price = Number(item?.unitPrice);
    if (!Number.isFinite(qty) || !Number.isFinite(price)) return sum;
    return sum + Math.max(0, qty) * Math.max(0, price);
  }, 0);
}

export function BillEditor({
  bill,
  initialDraft,
  failure,
  isBusy,
  onSave,
  onRetry,
  onDraftChange,
  onCancel,
}: BillEditorProps) {
  const { t } = useTranslation();

  const startingSource =
    failure?.action === "edit" && failure.submittedEdit
      ? failure.submittedEdit
      : initialDraft ?? { lines: bill.lines, discount: bill.discount };

  const {
    control,
    register,
    handleSubmit,
    trigger,
    formState: { errors, isDirty },
  } = useForm<BillEditorFormValues>({
    defaultValues: toFormValues(startingSource),
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "lines",
    rules: {
      validate: (value) =>
        value.length >= 1 || t("bills.editor.validation.atLeastOneLine"),
    },
  });

  const watchedValues = useWatch({ control });

  useEffect(() => {
    if (!isDirty || !watchedValues?.lines) return;
    onDraftChange(bill.id, {
      lines: watchedValues.lines.map((l) => ({
        id: l.lineId ?? makeUniqueLineId(),
        description: l.description ?? "",
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
      })),
      discount: Number(watchedValues.discount ?? 0),
    });
  }, [bill.id, isDirty, onDraftChange, watchedValues]);

  const liveSubtotal = computeSubtotal(watchedValues?.lines);
  const rawDiscount = Number(watchedValues?.discount);
  const safeDiscount = Number.isFinite(rawDiscount) ? rawDiscount : 0;
  const liveTotal = liveSubtotal - safeDiscount;

  const onSubmit = async (values: BillEditorFormValues) => {
    await onSave(toApiPayload(values));
  };

  const handleCancel = () => {
    onCancel();
  };

  const linesArrayError = errors.lines?.root?.message ?? errors.lines?.message;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="mt-4 rounded-xl border border-teal-200 bg-teal-50/40 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200/70 pb-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {t("bills.editor.title", { id: bill.id })}
        </h3>
        <button
          type="button"
          onClick={() => {
            append({
              lineId: makeUniqueLineId(),
              description: "",
              quantity: 1,
              unitPrice: 0,
            });
          }}
          disabled={isBusy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("bills.editor.addLine")}</span>
        </button>
      </div>

      <fieldset disabled={isBusy} className="mt-3 space-y-3">
        <legend className="sr-only">{t("bills.editor.linesLegend")}</legend>

        {linesArrayError ? (
          <p role="alert" className="text-xs font-medium text-rose-700">
            {linesArrayError}
          </p>
        ) : null}

        <div className="space-y-3">
          {fields.map((field, index) => {
            const lineErrors = errors.lines?.[index];
            const currentLine = watchedValues?.lines?.[index];
            const qtyNum = Number(currentLine?.quantity);
            const priceNum = Number(currentLine?.unitPrice);
            const lineAmount =
              Number.isFinite(qtyNum) && Number.isFinite(priceNum)
                ? Math.max(0, qtyNum) * Math.max(0, priceNum)
                : 0;

            return (
              <div
                key={field.id}
                className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs"
              >
                <input type="hidden" {...register(`lines.${index}.lineId`)} />

                <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-start">
                  <div className="md:col-span-5">
                    <label
                      htmlFor={`bill-${bill.id}-line-${index}-desc`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      {t("bills.editor.descriptionLabel")}
                    </label>
                    <input
                      id={`bill-${bill.id}-line-${index}-desc`}
                      type="text"
                      placeholder={t("bills.editor.descriptionPlaceholder")}
                      aria-invalid={Boolean(lineErrors?.description)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 disabled:bg-slate-100"
                      {...register(`lines.${index}.description`, {
                        validate: (val) =>
                          val.trim().length > 0 ||
                          t("bills.editor.validation.descriptionRequired"),
                      })}
                    />
                    {lineErrors?.description ? (
                      <p className="mt-1 text-xs text-rose-700">
                        {lineErrors.description.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3 md:col-span-4">
                    <div>
                      <label
                        htmlFor={`bill-${bill.id}-line-${index}-qty`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        {t("bills.editor.quantityLabel")}
                      </label>
                      <input
                        id={`bill-${bill.id}-line-${index}-qty`}
                        type="number"
                        step={1}
                        min={1}
                        inputMode="numeric"
                        aria-invalid={Boolean(lineErrors?.quantity)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 disabled:bg-slate-100"
                        {...register(`lines.${index}.quantity`, {
                          valueAsNumber: true,
                          onChange: () => {
                            void trigger("discount");
                          },
                          validate: (val) =>
                            (Number.isInteger(val) && val >= 1) ||
                            t("bills.editor.validation.quantityInteger"),
                        })}
                      />
                      {lineErrors?.quantity ? (
                        <p className="mt-1 text-xs text-rose-700">
                          {lineErrors.quantity.message}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`bill-${bill.id}-line-${index}-price`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        {t("bills.editor.unitPriceLabel")}
                      </label>
                      <input
                        id={`bill-${bill.id}-line-${index}-price`}
                        type="number"
                        step={1}
                        min={0}
                        inputMode="numeric"
                        aria-invalid={Boolean(lineErrors?.unitPrice)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 disabled:bg-slate-100"
                        {...register(`lines.${index}.unitPrice`, {
                          valueAsNumber: true,
                          onChange: () => {
                            void trigger("discount");
                          },
                          validate: (val) =>
                            (Number.isInteger(val) && val >= 0) ||
                            t("bills.editor.validation.unitPriceInteger"),
                        })}
                      />
                      {lineErrors?.unitPrice ? (
                        <p className="mt-1 text-xs text-rose-700">
                          {lineErrors.unitPrice.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 md:col-span-3 md:pt-5">
                    <div>
                      <span className="text-xs text-slate-500 md:hidden">
                        {t("bills.editor.lineAmountLabel")}:{" "}
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-slate-900">
                        {formatInr(lineAmount)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        remove(index);
                        void trigger("discount");
                      }}
                      aria-label={t("bills.editor.removeLine", { index: index + 1 })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="md:sr-only">{t("common.remove")}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <label
              htmlFor={`bill-${bill.id}-discount`}
              className="block text-xs font-medium text-slate-700"
            >
              {t("bills.editor.discountLabel")}
            </label>
            <input
              id={`bill-${bill.id}-discount`}
              type="number"
              step={1}
              min={0}
              inputMode="numeric"
              aria-invalid={Boolean(errors.discount)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 disabled:bg-slate-100"
              {...register("discount", {
                valueAsNumber: true,
                validate: (val, formValues) => {
                  if (!Number.isInteger(val)) {
                    return t("bills.editor.validation.discountInteger");
                  }
                  const sub = computeSubtotal(formValues.lines);
                  if (val < 0 || val > sub) {
                    return t("bills.editor.validation.discountRange");
                  }
                  return true;
                },
              })}
            />
            {errors.discount ? (
              <p className="mt-1 text-xs text-rose-700">{errors.discount.message}</p>
            ) : null}
          </div>

          <dl className="grid grid-cols-3 gap-4 text-right sm:gap-6">
            <div>
              <dt className="text-xs text-slate-500">{t("bills.editor.liveSubtotal")}</dt>
              <dd className="text-sm font-medium tabular-nums text-slate-800">
                {formatInr(liveSubtotal)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">{t("bills.editor.liveDiscount")}</dt>
              <dd className="text-sm font-medium tabular-nums text-slate-800">
                −{formatInr(Math.max(0, safeDiscount))}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-600">{t("bills.editor.liveTotal")}</dt>
              <dd className="text-base font-bold tabular-nums text-teal-800">
                {formatInr(liveTotal)}
              </dd>
            </div>
          </dl>
        </div>
      </fieldset>

      {failure?.action === "edit" ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <span>{translateErrorCode(t, failure.error.code)}</span>
          </div>
          {failure.error.retryable && onRetry ? (
            <button
              type="button"
              onClick={() => void onRetry()}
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
        </div>
      ) : null}

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={handleCancel}
          disabled={isBusy}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("bills.editor.cancelEdit")}
        </button>
        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          <span>{isBusy ? t("bills.editor.savingChanges") : t("bills.editor.saveChanges")}</span>
        </button>
      </div>
    </form>
  );
}
