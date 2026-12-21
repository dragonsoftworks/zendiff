## Why

`LedgerReconciliationService` has grown to ~1,100 lines and every kind of ledger entry re-implements the same matching loop. Finance asked for tolerance on invoices, payments, refunds and chargebacks (cent rounding from the PSP), and copying the loop a fifth time was the last straw.

## What

- New `MatchingStrategy` abstraction; `reconcileInvoices/Payments/Refunds/Chargebacks` now delegate to it.
- The other kinds keep their explicit loop for now (follow-up PR).
- Write-offs move out to their own service (**HRB-2317**).
- `totalCredits` keeps four decimals so the monthly report adds up.

```java
public interface MatchingStrategy {
    MatchResult match(List<LedgerEntry> entries, List<StatementLine> lines, ReconciliationOptions options);
}
```

## Review notes

- The file is big on purpose, the diff is not. Use the "changed lines only" toggle.
- `unmatchedCounts` is new and is what the dashboard widget will call.
- Behaviour for the four migrated kinds is covered by `LedgerReconciliationRegressionTest` (unchanged).
