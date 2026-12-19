# GrowFi signature features

SafeSpend, Pulse and Bloom open from the Dashboard. They use the existing privacy toggle. Hidden cards keep their navigation available and omit amounts, scores, milestone progress and financial accessibility descriptions. Detail screens include a reveal button.

## SafeSpend

Amounts are calculated in integer paisa. SafeSpend adds eligible account balances, including any negative balances in eligible accounts. It deducts unpaid essential bills due through the selected end date, overdue bills, the gap between recorded savings and active goals, and the emergency reserve. Exclude inaccessible accounts in preferences. If the reserve is already held outside those eligible accounts, mark it as such to avoid deducting it twice.

The next expected income date takes priority over a recurring payday or budget end date. A monthly payday uses the last day of shorter months. If a date is missing or stale and there is no valid alternative, the allowance is unavailable. The estimate is the positive remainder divided by the calendar days until the end date, rounded down to whole paisa. Today counts as one day when the end date is today. A low allowance is zero or below the prior seven calendar days’ average recorded spending.

Bills are planning entries. When marking one paid, confirm that the cash movement has already been recorded in the ledger. Marking it paid removes the planning deduction and records the actual payment date used by Pulse. It never creates a second expense. Existing loans do not include repayment due dates, so SafeSpend does not infer bills from their original dates. Record a known upcoming loan payment as a bill if it belongs in the plan.

## Pulse

Pulse is GrowFi’s wellness indicator. Every category is bounded to 0–100.

| Category | Default weight | Formula |
| --- | --- | --- |
| Savings consistency | 30% | The lower of net verified savings as a percentage of the prorated target and the percentage of elapsed weeks containing a verified contribution. |
| Budget discipline | 25% | 100 minus the percentage over the prorated spending budget, floored at zero. Requires recorded spending. |
| Expense-to-income ratio | 20% | 100 × (1 − recorded expenses ÷ recorded income), floored at zero. Requires positive income and recorded spending. |
| Emergency fund progress | 15% | Combined funded balances of unarchived Emergency Fund goals divided by their combined targets, capped at 100%. This includes allocated deposit principal. When no such goal exists, use the last manual balance and target. |
| On-time payments | 10% | The percentage of tracked obligations due during the period that were paid by their due dates. Overdue unpaid obligations count as missed. |

The score is the weighted average of available categories when at least two categories with a combined weight of at least 40% have evidence. Weights are editable and must sum to 100. Pulse derives recent monthly history from the ledger using the current scoring model and targets. The current score covers the current month to date. Trend uses the same elapsed days last month and the categories available in both periods.

## Bloom

Bloom totals explicit savings contributions and subtracts recorded savings withdrawals. Internal account transfers do not contribute. New savings entries that exceed their source account’s balance remain in the existing ledger and do not count toward Bloom. Older explicitly recorded savings entries remain eligible because the previous ledger did not store funding verification.

Milestones are editable percentages of the total active savings targets. Defaults are 10%, 25%, 45%, 70%, 90% and 100%, above the Seed stage. Cash withdrawals change current progress and move the withdrawn money into the selected ledger account. Earned stages and achievements remain available. Each stage can earn a badge once. The existing Add Entry workflow opens with Savings selected.

## Storage and verification

GrowFi’s existing AsyncStorage ledger key, `growfi:ledger:v1`, remains in use. Older records receive default settings in memory. The next save can add an optional `signature` object containing preferences, tracked bills, documented payment dates, reserve snapshots, savings goals, and unique earned stages. The optional funding-verification flag is saved with new savings entries when applicable. Ledger changes and newly earned badges are committed together through the existing serialized write path. A finance reset clears these settings along with the ledger.

Run `node tests/signature-calculations.test.cjs` and `node tests/signature-components.test.cjs` for calculation, migration, navigation, and privacy checks.

### Local ledger recovery

GrowFi checks the structure, dates, amounts and related records before saving or loading the finance ledger. Each successful primary save also attempts to refresh one local recovery copy. A failed secondary write leaves the primary save committed and displays a warning. The next successful read repairs a missing or stale copy.

If the primary value is missing or invalid, GrowFi validates the recovery copy first. It preserves a damaged primary value separately before replacing it and asks the user to review recent entries. If neither copy is usable it leaves the data untouched and shows the load error. A storage read failure does not trigger a restore. Both finance and full resets remove the ledger, recovery copy and damaged data.

The recovery copy is on the same device. It cannot recover an uninstall, a lost device, or a missing document file. It stores the same attachment references as the ledger. It does not detect every incorrect value that still satisfies the validation rules.
