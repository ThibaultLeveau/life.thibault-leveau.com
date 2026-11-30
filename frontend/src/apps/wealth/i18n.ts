import i18next from "i18next";
import fr from "./locales/fr.json";
import en from "./locales/en.json";
export const resources = { fr, en };
export type MessageKey = keyof typeof fr;
i18next.addResourceBundle("fr", "wealth", fr);
i18next.addResourceBundle("en", "wealth", en);
export const tr = (key: MessageKey, values?: Record<string, unknown>): string =>
  i18next.t(key, { ns: "wealth", ...values });
export const money = (cents: number, compact = false) =>
  new Intl.NumberFormat(i18next.language, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: compact ? 0 : 2,
    notation: compact ? "compact" : "standard",
  }).format(cents / 100);
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat(i18next.language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date + "T12:00:00"));
export const typeLabel = (entry: {
  builtin_key: string | null;
  type_name: string;
}) =>
  entry.builtin_key
    ? tr(`type_${entry.builtin_key}` as MessageKey)
    : entry.type_name;
/** Parse user-entered euros without rounding a binary floating-point amount. */
export function cents(value: string): number | null {
  const clean = value
    .trim()
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(",", ".");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.replace("-", "").split(".");
  const result =
    (Number(whole) * 100 + Number(fraction.padEnd(2, "0"))) *
    (clean.startsWith("-") ? -1 : 1);
  return Number.isSafeInteger(result) && Math.abs(result) <= 10_000_000_000_000
    ? result
    : null;
}
export const amount = (value: number) => (value / 100).toFixed(2);
