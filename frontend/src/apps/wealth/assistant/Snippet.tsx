import { SnippetDetails } from "../../../platform/assistant/components/SnippetDetails";
import { record, snippetValue } from "../../../platform/assistant/snippets";
import type { AssistantSnippetProps } from "../../../platform/assistant/types";
import { SnippetSummary } from "../../../shared/ui/SnippetSummary";
import { money, tr } from "../i18n";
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
          entries: tr("accounts"),
          types: tr("settings"),
          schedule: tr("schedule"),
          category: tr("category"),
        }}
        formatValue={(key, value) =>
          key.endsWith("_cents") && typeof value === "number"
            ? money(value)
            : undefined
        }
      />
    </>
  );
}
