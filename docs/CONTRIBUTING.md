# Contributing

Thank you for helping. Small, focused changes are the easiest to review.

## Before you start

- Read [STATUS](../STATUS.md) (what really works) and [AGENTS](../AGENTS.md) (commands, folders, rules).
- For a larger change, open an issue first to agree on the approach.
- Be kind and specific: see the [code of conduct](../CODE_OF_CONDUCT.md).

## Set up

```bash
npm install
npx playwright install chromium   # once, for the browser tests
```

## Rules that keep the app honest

1. Never assume what is not in the loaded files: no default currency, site, supplier, price or zero standing in for a missing source. Say what is missing.
2. Numbers come from code. A model may word them; its own hypotheses are shown apart and labelled.
3. A test for every new rule or fix. Test first for analytics changes.
4. No product name or brand colour inside a component: use `BRAND` from `src/lib/branding.ts` and the tokens in `src/app/globals.css`.
5. UI text in plain English.

## Before opening a pull request

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

Then update [STATUS](../STATUS.md), [CHANGELOG](CHANGELOG.md) and any document the change affects, in the same pull request. Fill in the pull request template.

## Commits

Branch from `main`. One topic per commit, with a clear subject line in the imperative ("Add ...", "Fix ...").

## Licence

By contributing you agree that your contribution is released under the project's [MIT licence](../LICENSE).
