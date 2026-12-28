# 0004. Models interpret, code computes

Date: 2026-12-12. Status: accepted. Refines 0001 and 0003.

## Decision

A small local server holds the keys and calls models. It receives computed evidence, not files. Every answer is checked by code, and a deterministic answer is always available.

## Alternatives

- **Model in the browser with the key there:** the key would be exposed.
- **Model computes over raw rows:** not reproducible, not traceable, more data leaves the device.
- **A gateway or generative UI library:** one more party sees the data, and charts would be model-shaped. Here the model returns text and ids; the screens and every number stay the app's own.

## Consequences

The static export still works alone, without AI, API or MCP. A hosted version would need a server function, sign-in and a secret store.
