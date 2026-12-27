# zzz adapter

The manifest pins the official upstream zzz source. The pinned Tardy
dependency rejects ReleaseFast on Zig 0.17.1, but the same source builds with
ReleaseSafe. The adapter therefore records a ReleaseSafe measurement as
descriptive evidence; it must not be ranked directly against KokoW or http.zig
ReleaseFast results. Incremental streaming workloads remain explicitly
unsupported.
