// jsdom never loads a stylesheet: settle every `<link rel="stylesheet">` the app adds as loaded, so code that waits for one (MonacoLoader) does not sit out its guard.
new MutationObserver((records) => {
  for (const record of records) {
    for (const node of Array.from(record.addedNodes)) {
      if (node instanceof HTMLLinkElement && node.rel === "stylesheet") {
        queueMicrotask(() => node.dispatchEvent(new Event("load")));
      }
    }
  }
}).observe(document.head, { childList: true });
