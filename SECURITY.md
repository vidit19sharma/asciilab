# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| latest 1.x | ✅ |
| < 1.0 | ❌ |

Fixes ship in a new 1.x release of both `@asciilab/engine` and `asciilab`; the web app at
https://asciilab.pages.dev always runs the latest `main`.

## Reporting a vulnerability

Please report privately via GitHub Security Advisories:
https://github.com/vidit19sharma/asciilab/security/advisories/new

Do not open a public issue. Include the affected surface (web, CLI, library), version,
and a minimal reproduction. You will get an acknowledgement within **72 hours** and a
status update as the fix progresses. We credit reporters in the advisory unless you
prefer otherwise.

## Scope

Of particular interest: anything that causes image data to leave the user's device,
script injection through HTML/SVG exports or crafted FIGlet fonts, CSP bypasses on the
web app, and crashes or hangs triggered by crafted input files.
