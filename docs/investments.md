# Savings & Investments

Open the dashboard card and reveal financial details. Use the Overview, DPS and FDR tabs to create or import deposits, calculate estimates, review schedules and open individual records. Investment reports are also available from Reports.

## Accounting

GrowFi keeps the portfolio in the same device-local ledger as balances and Activity. Older ledgers without an investments array start with an empty portfolio. Each operation prepares a new ledger and commits one serialized snapshot through the existing guarded writer. External notification scheduling and document storage are separate from this commit.

- A funded FDR debits an account once. A new DPS starts at zero and each payment funds the investment. Existing deposits import without posting cash movements. Historical payment counts apply to the earliest scheduled periods. Imported FDR interest and tax are aggregate amounts, with no invented payment amounts per period.
- Activity links cash movements to investment and event IDs. Principal movements use the investment kind. Only actual gross interest contributes to income. Tax, charges and late fees contribute to expenses.
- A payment can cover one installment or allocate the amount over later unpaid installments. Corrections reverse and replace the payment in one save. Reversed events retain a reason in the investment history and are excluded from active ledger entries and totals.
- To settle, enter only newly received gross interest and new deductions. The net received must match the outstanding principal plus this interest less deductions. Renewal uses the chosen account for the surplus or top-up and creates a linked cycle. The renewal preference is informational and never moves funds automatically.
- Cancel a mistaken registration before later payments. Cancellation of an import removes its historical principal without crediting a cash account. Other funded closures use settlement. Completed records can be archived and remain in reports.
- Net worth includes account balances, funded savings, outstanding investment principal and loan receivables, less loan payables. Estimates do not increase this balance or SafeSpend.

## Estimates and dates

Amounts are stored in integer paisa. Enter dates as YYYY-MM-DD. A due day past the end of a month falls on the last day of that month. Month and year terms use calendar periods. Day terms and manual date overrides use actual days divided by the selected basis. DPS projections sum the contributions at the selected timing and compounding frequency. Bank-specific cash flows can differ. Use the confirmed net override for the final amount due. Payout schedules distribute estimated interest by elapsed days. The actual posted receipts determine income.

## Local data and reminders

Native attachments are copied to the app's documents directory. Ledger records store relative filenames. Web attachments use embedded data and are limited to about 350 KB per file. Copying just the ledger JSON does not copy native documents. There is no cloud account, cloud backup or separate user database in this version. Resetting financial data clears the investments and removes the native attachment directory.

Device reminders require permission. Local notifications are queued for 09:00 local time on the chosen advance day, on the due date and on the day after a missed DPS payment. Maturity reminders include the renewal preference. The nearest 60 upcoming reminders are reconciled on ledger changes and app foreground. Open the app periodically to replenish the queue. Web users can review due dates in the app.

## Verification

Run `node --test tests/*.test.cjs`, `npx expo lint` and `npx tsc --noEmit`. Use an SDK 58 development build for the native modules. On iOS and Android, verify document selection, sharing, notification permission denial, delivery, cancellation after payment and persistence across a cold start.

## Demo and local records

The read-only preview creates fictional Example Bank plans relative to the current month. It never imports them into the device ledger. Normal startup uses only the saved ledger.

An opted-in development server can resolve the Git-ignored `src/features/investments/localDeposits.private.ts` instead of the default no-op module. This requires `EXPO_PUBLIC_GROWFI_LOCAL_IMPORT=personal-deposits-2026` and a Metro restart when changing the resolver. The development bundle can contain personal records, so keep that server private. Production builds use the default module even if the local flag is set. Preserve the local file separately before moving this workspace.
