import i18n from "i18next";
import type { TFunction } from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import type { MockApiErrorCode } from "../api/mock-api";

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
    },
    lng: "en",
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatInr(amount: number): string {
  return inrFormatter.format(amount);
}

export function formatDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    const localDate = new Date(year, month, day);
    if (!Number.isNaN(localDate.getTime())) {
      return dateFormatter.format(localDate);
    }
  }
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime()) ? isoDate : dateFormatter.format(parsed);
}

export function formatDateTime(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  return Number.isNaN(parsed.getTime()) ? isoTimestamp : dateTimeFormatter.format(parsed);
}

export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

export function translateErrorCode(
  t: TFunction,
  code: MockApiErrorCode | "UNKNOWN",
): string {
  return t(`errors.${code}`, { defaultValue: t("errors.UNKNOWN") });
}

const KNOWN_SERVICES = new Set(Object.keys(en.seed.services));
const KNOWN_RULE_IDS = new Set(Object.keys(en.seed.rules));
const KNOWN_SUMMARY_IDS = new Set(Object.keys(en.seed.summaries));
const KNOWN_ACTORS = new Set(Object.keys(en.seed.correctedBy));

export function translateServiceDescription(
  t: TFunction,
  description: string,
): string {
  if (KNOWN_SERVICES.has(description)) {
    return t(`seed.services.${description}`, { defaultValue: description });
  }
  return description;
}

export function translateRuleText(
  t: TFunction,
  ruleId: string,
  originalText: string,
): string {
  if (KNOWN_RULE_IDS.has(ruleId)) {
    return t(`seed.rules.${ruleId}`, { defaultValue: originalText });
  }
  return originalText;
}

export function translateAiSummary(
  t: TFunction,
  billId: string,
  originalSummary: string,
): string {
  if (KNOWN_SUMMARY_IDS.has(billId)) {
    return t(`seed.summaries.${billId}`, { defaultValue: originalSummary });
  }
  return originalSummary;
}

export function translateCorrectedBy(
  t: TFunction,
  actor: string,
): string {
  if (KNOWN_ACTORS.has(actor)) {
    return t(`seed.correctedBy.${actor}`, { defaultValue: actor });
  }
  return actor;
}
