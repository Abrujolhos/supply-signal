# Security policy

## Supported versions

Only the latest release on the `main` branch receives fixes.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting instead: **Security > Report a vulnerability** on https://github.com/Abrujolhos/supply-signal.

Include what you found, how to reproduce it, and what an attacker could do with it. You will get an answer as soon as a maintainer can look at it. Please give us a reasonable time to fix the problem before you disclose it.

## Scope

Supply Signal is a single-user application that runs on one computer. Its security and privacy model, and its known limits, are described in [docs/SECURITY.md](docs/SECURITY.md). In short:

- Files are read and analysed in the browser; they are not uploaded.
- The optional local server listens on 127.0.0.1 only and refuses foreign Host and Origin headers.
- AI requests send computed evidence and a few sample comments, and for your own files only after you allow it.
- API keys are stored encrypted for the current Windows user, outside the project folder.

It has no user accounts, access control or audit log. Do not use it for personal or confidential data without your own privacy and security review.
