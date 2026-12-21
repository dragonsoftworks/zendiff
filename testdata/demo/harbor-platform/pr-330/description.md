"Billing" is overloaded (it means invoicing *and* subscription plans). This PR renames the package and the types that are about invoices to `invoicing`; subscriptions stay in `billing`.

Pure rename plus the import fixes, no logic touched except `InvoiceMapper` where the old mapping annotation was removed.

```bash
git diff --stat -M main...HEAD   # 14 files, 9 renames
```
