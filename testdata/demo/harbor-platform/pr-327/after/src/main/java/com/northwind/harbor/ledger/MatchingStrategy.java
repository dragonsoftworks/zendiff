package com.northwind.harbor.ledger;

import java.util.List;

/** Pairs ledger entries with bank statement lines. Implementations must not mutate the entries. */
public interface MatchingStrategy {

    MatchResult match(List<LedgerEntry> entries, List<StatementLine> lines, ReconciliationOptions options);
}
