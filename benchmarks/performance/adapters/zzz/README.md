# zzz adapter

The manifest pins the official upstream zzz source. The pinned Tardy
dependency builds with ReleaseSafe and uses the macOS kqueue backend; the
health/echo smoke passes on macOS arm64, but the quick run currently triggers
a query-path segmentation fault and exceeds the 1 GiB RSS limit. Windows
socket startup remains blocked, and incremental streaming workloads remain
explicitly unsupported.
