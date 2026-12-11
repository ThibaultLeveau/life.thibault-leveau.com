import i18next from "i18next";
import fr from "./locales/fr.json";
import en from "./locales/en.json";
export const resources = { fr, en };
export type MessageKey = keyof typeof fr;
i18next.addResourceBundle("fr", "agenda", fr);
i18next.addResourceBundle("en", "agenda", en);
export const tr = (key: MessageKey, values?: Record<string, unknown>): string =>
  i18next.t(key, { ns: "agenda", ...values });
export const dayLabel = (value: string, short = false) =>
  new Intl.DateTimeFormat(i18next.language, {
    weekday: short ? "short" : "long",
    day: "numeric",
    month: short ? "short" : "long",
  }).format(new Date(`${value}T12:00:00`));
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function addDays(value: string, count: number) {
  const d = new Date(`${value}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export const weekday = (value: string) =>
  (new Date(`${value}T12:00:00Z`).getUTCDay() + 6) % 7;
export const monday = (value: string) => addDays(value, -weekday(value));
export const clock = (value: string) => value.slice(0, 5);

export const boundedDate = (value: string) =>
  value < "1900-01-01"
    ? "1900-01-01"
    : value > "9998-12-31"
      ? "9998-12-31"
      : value;
