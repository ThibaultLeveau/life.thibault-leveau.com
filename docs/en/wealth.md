# Wealth

**Wealth** brings accounts, savings, assets and debts together at `/wealth`. Enable it in the application library; it is disabled by default. Balances are entered manually in euros, without bank connections or market quotes.

![Wealth overview showing net worth, assets, debts, history and allocation using fictional data.](../assets/screenshots/en/wealth-overview.png)

The gold identity uses the Wealth logo from the library. **Overview** brings net worth, assets, debts and savings together. Use the date selector in the net worth card to view another report; **Confirmed** identifies recorded balances.

On mobile, the **+** button in the heading opens report entry. The summary stays compact, chart labels remain readable and allocation becomes a bar with category amounts and percentages. Light, dark and system themes are supported in French and English.

![Overview at 320 px: compact balances and a readable chart.](../assets/screenshots/en/wealth-overview-mobile.png)

## Your first report

Open **Record balances**, choose a date, then **Add account** or **Add debt**. Enter a name, type and balance. Decimal commas and periods are accepted, with at most two decimal places. Accounts may have negative balances; debts must have a zero or positive remaining principal.

Add, edit or remove multiple entries before **Save report**. All changes are confirmed together. An error preserves your draft. **Undo removal** brings an entry back before saving; previously removed entries appear under **Removed accounts and debts**, with a **Restore** action. Removing an item never rewrites earlier reports.

On small screens, **Types** opens the same editor as **Manage types** on desktop. Names, types and amounts remain editable in each row; estimation guidance appears alongside monthly debts when relevant. Controls retain touch targets of at least 44 px.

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

![Report history with net balances and notes.](../assets/screenshots/en/wealth-history.png)

Detailed report, chart and schedule tables scroll horizontally within their own area. Use Tab to focus the table and arrow keys to scroll; the page stays within the screen width.

![Wealth entry on a narrow mobile screen.](../assets/screenshots/en/wealth-entry-mobile.png)

## Data, access and limits

Amounts are stored exactly as integer cents in PostgreSQL. Drafts exist only in memory and are lost after a confirmed departure or reload. Navigation, language changes and sign-out protect unsaved changes. Version conflicts preserve your draft; **Reload data** starts from server data after confirmation.

Disabling Wealth preserves types, accounts, debts, reports and corrections. Session, CSRF and owner checks protect all data. Every UI operation is available through the API. Life AI can read and propose the same actions, with previews and confirmation for writes. Habit Tracker and progression use the shared contracts described below. Rewards never depend on money held.

Limits: 100 active types, 200 entries per report, 1,000 retained accounts/debts, 5,000 report revisions, 600 displayed installments per debt. Each balance ranges from −100 billion to +100 billion euros; rates range from 0 to 50%. No multi-currency, imports, bank sync, quotes, tax, performance calculations or permanent history deletion.

[Wealth API](wealth-api.md) · [Backups](sauvegardes.md#wealth)

## Life AI

Life AI can read state, projections, schedules, reports and revisions, and propose types or a complete report. Try “Show my latest Wealth report” or “Prepare a report with my savings account at €1,250”. Both writes require preview and confirmation; balances must not be invented. **View all details** expands every card value with readable euros, rates and dates. Previews award no points; confirmation follows the same rules as the interface. Wealth must be enabled.

<a id="tracking-quests-and-settings"></a>

## Habit Tracker, quests and settings

Choose **Wealth** as a Habit Tracker source. Four counters measure confirmed reports, reports with accounts, reports with debts and review days. Four balance metrics expose assets, debts, net wealth and financial savings in euros: latest, average, minimum, maximum or change. They use the latest correction per report date, without projections or carrying values from outside the period. Missing measurements remain missing; change requires two dates and is not an investment return. See the [catalogue and period rules](integrations.md#wealth).

A non-empty first revision for a report date earns **25 XP**, regardless of balances, including zero or negative amounts. Corrections, same-date restorations, initially empty reports, type changes and projections earn nothing extra. Correcting an initially empty report remains ineligible. Active days use actual confirmation time, even for retrospective reports.

The **60 quests** cover report dates, reports with accounts, reports with debts (including repaid debts), distinct months covered by report dates, active days and streaks. The shared badge shows level, title, streak and three nearby quests; **Habit Tracker → Achievements → Wealth** opens the wall and journal. The badge works with Habit Tracker disabled. Disabling/re-enabling preserves data, rewards and usage days.

**Settings → Wealth** groups types and usage days; the progression timezone and vacations are under General. Save each form separately. Streaks follow selected weekdays; month quests also support monthly reviews. Older reports remain available as metrics; historical XP require an [explicit import](deploiement.md#wealth-integrations), never a read.

![Wealth settings: types and progression calendar.](../assets/screenshots/en/wealth-settings.png)

![The 60 Wealth quests in Habit Tracker.](../assets/screenshots/en/wealth-quests.png)

![Life AI Wealth card with a fictional report (simulated conversation receipt, real API data).](../assets/screenshots/en/wealth-assistant.png)
