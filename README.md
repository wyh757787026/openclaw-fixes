# OpenClaw Fixes

OpenClaw 2026.5.2 operator.admin scope fix - Workaround for CLI device approval deadlock

## Problem

After upgrading to OpenClaw 2026.5.2 (also affects 2026.3.13+), the CLI device is paired with only `operator.pairing` scope. This creates a **deadlock**: you cannot approve new devices because `openclaw devices approve` requires `operator.admin`, but you cannot gain `operator.admin` because you cannot run `devices approve`.

## Solution

This repository provides workaround scripts to fix the missing `operator.admin` scope.

## Files

- `fix-operator-scopes.sh` - Shell version (recommended)
- `fix-operator-scopes.js` - Node.js version (supports --dry-run)
- `fix-operator-scopes-README.md` - Detailed documentation

## Quick Start

```bash
bash fix-operator-scopes.sh
openclaw gateway restart
```

## Related Issue

- https://github.com/openclaw/openclaw/issues/77195

## License

MIT
