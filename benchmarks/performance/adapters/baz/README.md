# Baz adapter

This is a pinned Baz application adapter for the shared Performance Lab
contract. Baz requires Zig 0.17.1 and `ReleaseSafe`; the optimization difference
is recorded in `adapter.json` and makes Baz results descriptive rather than
directly rankable against the ReleaseFast adapters.

The adapter deliberately marks wildcard routing as `NOT_SUPPORTED`: Baz's
router has bounded named-segment captures but no catch-all route primitive.
No substitute route is used to manufacture a result for that workload.
