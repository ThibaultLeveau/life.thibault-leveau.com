# Wealth

**Wealth** brings accounts, savings, assets and debts together at `/wealth`. Enable it in the application library; it is disabled by default. Balances are entered manually in euros, without bank connections or market quotes.

![Wealth overview showing net worth, assets, debts, history and allocation using fictional data.](../assets/screenshots/en/wealth-overview.png)

## Your first report

Open **Record balances**, choose a date, then **Add account** or **Add debt**. Enter a name, type and balance. Decimal commas and periods are accepted, with at most two decimal places. Accounts may have negative balances; debts must have a zero or positive remaining principal.

Add, edit or remove multiple entries before **Save report**. All changes are confirmed together. An error preserves your draft. **Undo removal** brings an entry back before saving; previously removed entries appear under **Removed accounts and debts**, with a **Restore** action. Removing an item never rewrites earlier reports.

![Bulk balance entry with a configurable monthly debt.](../assets/screenshots/en/wealth-entry.png)

## Custom types

**Manage types** is available within balance entry and in Wealth settings. Defaults include current and savings accounts, PEA, PER, PEL, securities, crypto, real estate, other assets, one-off and monthly debts. Add a type, rename it, change its category or delete it. Reassign or remove active items using a type before deleting that type. Personal names are never translated.

Account categories are **Cash**, **Financial savings** (savings accounts), **Investments**, **Real estate** and **Other assets**. The financial savings indicator adds savings accounts and investments. To avoid double counting, enter an account total or its components as separate accounts, not both.

## Monthly debts

A monthly debt retains its payment, optional nominal annual rate (0% by default) and first payment date. The next report prefills an estimated remaining principal from the last confirmed balance. Correct it as needed: your confirmed value becomes the new reference point. One-off debts remain unchanged until you update them manually.

The overview’s **Repayment schedule** lists estimated payments, interest, principal repaid and remaining balances. The calculation applies the annual rate divided by twelve, rounded to the nearest cent, without insurance, fees, payment holidays or rate changes. Dates remain anchored to the first payment day: the 31st becomes the last day of a shorter month and returns to the 31st when possible. Payments must exceed estimated interest; the final payment is limited to the amount owed.

A report is an end-of-day balance: payments on that date are already included. Subsequent estimates include only later installments. Schedule changes apply after the newly confirmed report balance and never recalculate history. Estimates do not execute payments and do not write anything until you confirm.

## Reading the charts

- **Assets**: total positive account balances.
- **Debts**: declared debt principal plus the absolute value of overdrafts.
- **Net worth**: assets minus debts.
- **Financial savings**: signed total of savings and investment accounts.

The line chart shows confirmed balances over three months, twelve months or all time, relative to the latest report available. **View chart values** provides a keyboard-accessible table and report selection. Allocation uses positive assets by category, excluding debts and overdrafts. Selecting a report updates its indicators, account list and allocation.

Balance changes may reflect deposits, withdrawals, valuations, and account additions/removals. They are neither investment returns nor a savings rate. Empty accounts show clear guidance without fictional chart data.

## History and corrections

New reports follow chronological order from the latest report through today (Europe/Paris calendar date). Correct the latest report by choosing the same date. Its new revision replaces that chart point, while earlier revisions remain available in **History → Preserved corrections**. Historical balances, names, categories and schedules are frozen. Dates earlier than the latest report cannot be changed in this version.

![Wealth entry on a narrow mobile screen.](../assets/screenshots/en/wealth-entry-mobile.png)

## Data, access and limits

Amounts are stored exactly as integer cents in PostgreSQL. Drafts exist only in memory and are lost after a confirmed departure or reload. Navigation, language changes and sign-out protect unsaved changes. Version conflicts preserve your draft; **Reload data** starts from server data after confirmation.

Disabling Wealth preserves types, accounts, debts, reports and corrections. Session, CSRF and owner checks protect all data. Every UI operation is available through the API. Life AI can read and propose the same actions, with previews and confirmation for writes. Wealth does not award points for money held or expose Tracking metrics.

Limits: 100 active types, 200 entries per report, 1,000 retained accounts/debts, 5,000 report revisions, 600 displayed installments per debt. Each balance ranges from −100 billion to +100 billion euros; rates range from 0 to 50%. No multi-currency, imports, bank sync, quotes, tax, performance calculations or permanent history deletion.

[Wealth API](wealth-api.md) · [Backups](sauvegardes.md#wealth)
