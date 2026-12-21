package com.northwind.harbor.ledger;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Month-end reconciliation of the general ledger against bank statements. One block per entry kind;
 * the blocks are intentionally explicit so a finance reviewer can read a single kind in isolation.
 */
@Service
public class LedgerReconciliationService {

    private static final Logger log = LoggerFactory.getLogger(LedgerReconciliationService.class);

    private final LedgerRepository ledger;
    private final StatementRepository statements;
    private final Clock clock;

    public LedgerReconciliationService(LedgerRepository ledger, StatementRepository statements, Clock clock) {
        this.ledger = ledger;
        this.statements = statements;
        this.clock = clock;
    }

    // ---- Invoices -------------------------------------------------------------------------------

    /**
     * Matches invoice ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileInvoices(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findInvoices(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.INVOICE);
        log.debug("Reconciling {} invoice entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.INVOICE, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalInvoices(YearMonth period) {
        return ledger.findInvoices(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleInvoices(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findInvoices(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateInvoice(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Invoice " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Invoice " + entry.id() + " has no reference");
        }
    }

    // ---- Payments -------------------------------------------------------------------------------

    /**
     * Matches payment ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcilePayments(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findPayments(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.PAYMENT);
        log.debug("Reconciling {} payment entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.PAYMENT, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalPayments(YearMonth period) {
        return ledger.findPayments(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> stalePayments(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findPayments(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validatePayment(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Payment " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Payment " + entry.id() + " has no reference");
        }
    }

    // ---- Refunds -------------------------------------------------------------------------------

    /**
     * Matches refund ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileRefunds(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findRefunds(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.REFUND);
        log.debug("Reconciling {} refund entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.REFUND, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalRefunds(YearMonth period) {
        return ledger.findRefunds(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleRefunds(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findRefunds(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateRefund(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Refund " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Refund " + entry.id() + " has no reference");
        }
    }

    // ---- Chargebacks -------------------------------------------------------------------------------

    /**
     * Matches chargeback ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileChargebacks(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findChargebacks(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.CHARGEBACK);
        log.debug("Reconciling {} chargeback entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.CHARGEBACK, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalChargebacks(YearMonth period) {
        return ledger.findChargebacks(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleChargebacks(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findChargebacks(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateChargeback(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Chargeback " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Chargeback " + entry.id() + " has no reference");
        }
    }

    // ---- Payouts -------------------------------------------------------------------------------

    /**
     * Matches payout ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcilePayouts(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findPayouts(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.PAYOUT);
        log.debug("Reconciling {} payout entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.PAYOUT, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalPayouts(YearMonth period) {
        return ledger.findPayouts(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> stalePayouts(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findPayouts(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validatePayout(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Payout " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Payout " + entry.id() + " has no reference");
        }
    }

    // ---- Credits -------------------------------------------------------------------------------

    /**
     * Matches credit ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileCredits(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findCredits(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.CREDIT);
        log.debug("Reconciling {} credit entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.CREDIT, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalCredits(YearMonth period) {
        return ledger.findCredits(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleCredits(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findCredits(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateCredit(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Credit " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Credit " + entry.id() + " has no reference");
        }
    }

    // ---- Adjustments -------------------------------------------------------------------------------

    /**
     * Matches adjustment ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileAdjustments(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findAdjustments(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.ADJUSTMENT);
        log.debug("Reconciling {} adjustment entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.ADJUSTMENT, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalAdjustments(YearMonth period) {
        return ledger.findAdjustments(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleAdjustments(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findAdjustments(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateAdjustment(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Adjustment " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Adjustment " + entry.id() + " has no reference");
        }
    }

    // ---- Fees -------------------------------------------------------------------------------

    /**
     * Matches fee ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileFees(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findFees(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.FEE);
        log.debug("Reconciling {} fee entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.FEE, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalFees(YearMonth period) {
        return ledger.findFees(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleFees(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findFees(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateFee(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Fee " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Fee " + entry.id() + " has no reference");
        }
    }

    // ---- Taxes -------------------------------------------------------------------------------

    /**
     * Matches tax ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileTaxes(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findTaxes(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.TAX);
        log.debug("Reconciling {} tax entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.TAX, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalTaxes(YearMonth period) {
        return ledger.findTaxes(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleTaxes(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findTaxes(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateTax(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Tax " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Tax " + entry.id() + " has no reference");
        }
    }

    // ---- Transfers -------------------------------------------------------------------------------

    /**
     * Matches transfer ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileTransfers(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findTransfers(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.TRANSFER);
        log.debug("Reconciling {} transfer entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.TRANSFER, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalTransfers(YearMonth period) {
        return ledger.findTransfers(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleTransfers(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findTransfers(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateTransfer(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Transfer " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Transfer " + entry.id() + " has no reference");
        }
    }

    // ---- Disputes -------------------------------------------------------------------------------

    /**
     * Matches dispute ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileDisputes(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findDisputes(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.DISPUTE);
        log.debug("Reconciling {} dispute entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.DISPUTE, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalDisputes(YearMonth period) {
        return ledger.findDisputes(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleDisputes(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findDisputes(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateDispute(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Dispute " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Dispute " + entry.id() + " has no reference");
        }
    }

    // ---- Reserves -------------------------------------------------------------------------------

    /**
     * Matches reserve ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileReserves(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findReserves(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.RESERVE);
        log.debug("Reconciling {} reserve entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.RESERVE, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalReserves(YearMonth period) {
        return ledger.findReserves(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleReserves(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findReserves(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateReserve(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Reserve " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Reserve " + entry.id() + " has no reference");
        }
    }

    // ---- Deposits -------------------------------------------------------------------------------

    /**
     * Matches deposit ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileDeposits(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findDeposits(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.DEPOSIT);
        log.debug("Reconciling {} deposit entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.DEPOSIT, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalDeposits(YearMonth period) {
        return ledger.findDeposits(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleDeposits(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findDeposits(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateDeposit(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Deposit " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Deposit " + entry.id() + " has no reference");
        }
    }

    // ---- Interests -------------------------------------------------------------------------------

    /**
     * Matches interest ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileInterests(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findInterests(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.INTEREST);
        log.debug("Reconciling {} interest entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.INTEREST, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalInterests(YearMonth period) {
        return ledger.findInterests(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleInterests(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findInterests(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateInterest(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Interest " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Interest " + entry.id() + " has no reference");
        }
    }

    // ---- Subsidies -------------------------------------------------------------------------------

    /**
     * Matches subsidy ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileSubsidies(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findSubsidies(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.SUBSIDY);
        log.debug("Reconciling {} subsidy entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.SUBSIDY, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalSubsidies(YearMonth period) {
        return ledger.findSubsidies(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleSubsidies(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findSubsidies(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateSubsidy(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Subsidy " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Subsidy " + entry.id() + " has no reference");
        }
    }

    // ---- Rebates -------------------------------------------------------------------------------

    /**
     * Matches rebate ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileRebates(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findRebates(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.REBATE);
        log.debug("Reconciling {} rebate entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.REBATE, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalRebates(YearMonth period) {
        return ledger.findRebates(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleRebates(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findRebates(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateRebate(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Rebate " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Rebate " + entry.id() + " has no reference");
        }
    }

    // ---- Levies -------------------------------------------------------------------------------

    /**
     * Matches levy ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileLevies(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findLevies(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.LEVY);
        log.debug("Reconciling {} levy entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.LEVY, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalLevies(YearMonth period) {
        return ledger.findLevies(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleLevies(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findLevies(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateLevy(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Levy " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Levy " + entry.id() + " has no reference");
        }
    }

    // ---- Penalties -------------------------------------------------------------------------------

    /**
     * Matches penalty ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcilePenalties(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findPenalties(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.PENALTY);
        log.debug("Reconciling {} penalty entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.PENALTY, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalPenalties(YearMonth period) {
        return ledger.findPenalties(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> stalePenalties(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findPenalties(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validatePenalty(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Penalty " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Penalty " + entry.id() + " has no reference");
        }
    }

    // ---- Writeoffs -------------------------------------------------------------------------------

    /**
     * Matches writeoff ledger entries against the bank statement lines of the given period. Entries that
     * share a reference and an amount are paired; the rest are reported as unmatched.
     */
    public ReconciliationResult reconcileWriteoffs(YearMonth period, ReconciliationOptions options) {
        List<LedgerEntry> entries = ledger.findWriteoffs(period);
        List<StatementLine> lines = statements.findLines(period, EntryKind.WRITEOFF);
        log.debug("Reconciling {} writeoff entries against {} statement lines for {}", entries.size(), lines.size(), period);

        Map<String, List<StatementLine>> byReference = lines.stream()
                .collect(Collectors.groupingBy(StatementLine::reference));
        List<Match> matches = new ArrayList<>();
        List<LedgerEntry> unmatched = new ArrayList<>();
        for (LedgerEntry entry : entries) {
            List<StatementLine> candidates = byReference.getOrDefault(entry.reference(), List.of());
            Optional<StatementLine> hit = candidates.stream()
                    .filter(line -> line.amount().compareTo(entry.amount()) == 0)
                    .filter(line -> !line.matched())
                    .findFirst();
            if (hit.isPresent()) {
                hit.get().markMatched();
                matches.add(new Match(entry.id(), hit.get().id(), MatchKind.EXACT));
            } else {
                unmatched.add(entry);
            }
        }
        return new ReconciliationResult(EntryKind.WRITEOFF, matches, unmatched, options.tolerance());
    }

    public BigDecimal totalWriteoffs(YearMonth period) {
        return ledger.findWriteoffs(period).stream()
                .map(LedgerEntry::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_EVEN);
    }

    public List<LedgerEntry> staleWriteoffs(YearMonth period, Duration maxAge) {
        Instant cutoff = clock.instant().minus(maxAge);
        return ledger.findWriteoffs(period).stream()
                .filter(entry -> entry.createdAt().isBefore(cutoff))
                .filter(entry -> entry.status() != EntryStatus.SETTLED)
                .sorted(Comparator.comparing(LedgerEntry::createdAt))
                .toList();
    }

    private void validateWriteoff(LedgerEntry entry) {
        if (entry.amount().signum() == 0) {
            throw new InvalidLedgerEntry("Writeoff " + entry.id() + " has a zero amount");
        }
        if (entry.reference() == null || entry.reference().isBlank()) {
            throw new InvalidLedgerEntry("Writeoff " + entry.id() + " has no reference");
        }
    }

    // ---- helpers ------------------------------------------------------------------------------

    private static String describe(LedgerEntry entry) {
        return entry.kind() + "/" + entry.reference() + " " + entry.amount().toPlainString() + " " + entry.currency() + " (" + entry.status() + ", created " + entry.createdAt() + ", booked by " + entry.bookedBy() + ")";
    }
}
