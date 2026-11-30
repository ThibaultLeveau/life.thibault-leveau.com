import { SnippetDetails } from "../../../platform/assistant/components/SnippetDetails";
import { record, snippetValue } from "../../../platform/assistant/snippets";
import type { AssistantSnippetProps } from "../../../platform/assistant/types";
import { SnippetSummary } from "../../../shared/ui/SnippetSummary";
import { formatLocale } from "../../../shared/i18n";
import { dateLabel, money, resources, tr, type MessageKey } from "../i18n";
export function Snippet({ snippet }: AssistantSnippetProps) {
  const value = snippetValue(snippet),
    item = record(value);
  return (
    <>
      <SnippetSummary icon="wallet">
        <strong>{tr("app")}</strong>
        {typeof item.net_cents === "number" && (
          <p>
            {tr("net")} · {money(item.net_cents)}
          </p>
        )}
      </SnippetSummary>
      <SnippetDetails
        value={value}
        labels={{
          balance_cents: tr("balance"),
          net_cents: tr("net"),
          assets_cents: tr("assets"),
          debts_cents: tr("debts"),
          savings_cents: tr("savings"),
          payment_cents: tr("payment_short"),
          interest_cents: tr("interest"),
          principal_cents: tr("principal"),
          remaining_cents: tr("remaining_short"),
          as_of: tr("date"),
          entries: tr("snippet_entries"),
          items: tr("snippet_entries"),
          types: tr("settings"),
          schedule: tr("schedule"),
          category: tr("category"),
          history: tr("history"),
          kind: tr("snippet_kind"),
          type_name: tr("type"),
          builtin_key: tr("snippet_builtin"),
          annual_rate_bps: tr("rate"),
          first_payment_on: tr("first_payment"),
          balance_date: tr("snippet_balance_date"),
          on: tr("due_on"),
          installments: tr("schedule"),
          payments: tr("snippet_payments"),
          estimated: tr("snippet_estimated"),
          truncated: tr("snippet_truncated"),
          currency: tr("snippet_currency"),
          today: tr("snippet_today"),
          revision: tr("snippet_revision"),
          note: tr("note"),
        }}
        formatValue={(key, value) => {
          if (key.endsWith("_cents") && typeof value === "number")
            return money(value);
          if (key === "annual_rate_bps" && typeof value === "number")
            return new Intl.NumberFormat(formatLocale(), {
              style: "percent",
              maximumFractionDigits: 2,
            }).format(value / 10000);
          if (
            ["as_of", "on", "today"].includes(key) &&
            typeof value === "string"
          )
            return dateLabel(value);
          const label = key === "builtin_key" ? `type_${value}` : value;
          if (
            ["kind", "category", "builtin_key"].includes(key) &&
            typeof label === "string" &&
            Object.hasOwn(resources.fr, label)
          )
            return tr(label as MessageKey);
          return undefined;
        }}
      />
    </>
  );
}
