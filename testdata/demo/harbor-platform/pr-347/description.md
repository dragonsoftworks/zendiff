## Audit log export

Adds an **Export CSV** button to the audit log. The file is built in the browser from the rows on screen.

```ts
const csv = toCsv(rows, ['timestamp', 'actor', 'action', 'target']);
```

Exported columns follow the screen; filters apply.
