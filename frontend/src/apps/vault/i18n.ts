import i18next from "i18next";
import fr from "./locales/fr.json";
import en from "./locales/en.json";
export const resources = { fr, en };
export type MessageKey = keyof typeof fr;
i18next.addResourceBundle("fr", "vault", fr);
i18next.addResourceBundle("en", "vault", en);
export const tr = (key: MessageKey, values?: Record<string, unknown>): string =>
  i18next.t(key, { ns: "vault", ...values });
export const dateLabel = (value: string) =>
  new Intl.DateTimeFormat(i18next.language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value.length === 10 ? `${value}T12:00:00` : value));
export function bytes(value: number) {
  const unit = value >= 1024 * 1024 ? "MiB" : value >= 1024 ? "KiB" : "B";
  return `${new Intl.NumberFormat(i18next.language, { maximumFractionDigits: unit === "MiB" ? 1 : 0 }).format(value / (unit === "MiB" ? 1024 * 1024 : unit === "KiB" ? 1024 : 1))} ${unit}`;
}
