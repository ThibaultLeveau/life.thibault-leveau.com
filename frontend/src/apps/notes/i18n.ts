import i18next from "i18next";
import fr from "./locales/fr.json";
import en from "./locales/en.json";
export const resources = { fr, en };
export type MessageKey = keyof typeof fr;
i18next.addResourceBundle("fr", "notes", fr);
i18next.addResourceBundle("en", "notes", en);
export const tr = (key: MessageKey, values?: Record<string, unknown>): string =>
  i18next.t(key, { ns: "notes", ...values });
export const dateLabel = (date: string, time = false) =>
  new Intl.DateTimeFormat(i18next.language, {
    dateStyle: "medium",
    ...(time ? { timeStyle: "short" as const } : {}),
  }).format(new Date(date));
