# Security Policy

FlakyHunter runs entirely in the browser; imported CI history never leaves the device and is stored only in localStorage.

- Report vulnerabilities privately via GitHub Security Advisories on this repository, or open an issue without exploit details.
- XSS via crafted test names is the main threat model — all rendering escapes user input; regressions are treated as security bugs.
- Supported version: latest `main`.
