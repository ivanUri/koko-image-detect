# ADR-0076: Optional port fallback and a listening notification

## Status

Accepted.

## Context

A busy port ended `serve` with an error, which is unwelcome during local
development. An application cannot probe for a free port itself: on Windows
Zig 0.17.1 binds in a shareable mode (ADR-0068), so a probe succeeds on a port
that is already served. An application also had no point at which to announce
the bound address, so it logged one before knowing the bind succeeded.

## Decision

- `server.Options.port_attempts` (default `1`) is the number of consecutive
  ports tried while a port is in use or refused. Other errors end at once.
- `server.Options.on_listening` is called once with the bound address.
- Listeners stay exclusive.

## Alternatives

- Fallback on by default: rejected, because a server behind a proxy would move
  to a port nothing forwards to instead of failing.
- Asking the operating system for any free port: rejected, because the address
  would differ on every start.

## Consequences and migration

The defaults keep the previous behavior. A caller that enables the fallback
must read the bound port from `on_listening`. Rollback is removing both fields.
