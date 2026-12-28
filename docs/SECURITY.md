# Security and privacy

- **Files** are read and analysed in the browser. They are not uploaded to the local server or anywhere else.
- **AI requests** send the computed evidence of a finding or an overview, plus a few sample comments, to the configured model. Synthetic data only, until the user presses "Allow AI analysis" (or switches on "Allow my own data"); after that the overview summary is requested automatically. "New analysis" withdraws the permission. Free providers may log or train on what they receive.
- **Documents without a table:** "Read it with AI" sends the text of that document to the configured model, not only computed evidence.
- **Your own service:** must be https, or http on this computer. Its key is stored encrypted and is dropped if the address changes.
- **Untrusted text:** comments are marked as data in the prompt, answers are checked and shown as plain text, and the models have no tools. The checks are limited ([AI_LAYER](AI_LAYER.md)): a person validates every answer.
- **Keys:** encrypted with Windows DPAPI outside the repository, or environment variables. Never sent to the browser.
- **Local server:** listens on 127.0.0.1; refuses foreign Host and Origin headers; app endpoints need a custom header; `/api/v1` needs a token (only its hash is stored); request bodies are capped.
- **Limits of the above:** another program running as the same user can call the app endpoints and use the keys' quota (capped at 200 paid calls a day).
- **Storage:** IndexedDB and localStorage of the browser profile, and saved AI answers in `%LOCALAPPDATA%\SupplySignal`, unencrypted.
- **Browser policy:** `connect-src 'self'`: pages only talk to the app itself.
- **Uploads:** 25 MB per file; screenshot 2 MB. CSV cells that start like a formula are escaped.
- **Dependencies:** `npm audit` reported no known vulnerabilities (2026-12-28).

Not suitable for personal or confidential data without a privacy and security review: no user accounts, access control or audit log.
- **Key included in a package** (`npm run package -- --key-file`): anyone who has the zip can read it. Use a separate key with a low spending limit and revoke it after the evaluation.
