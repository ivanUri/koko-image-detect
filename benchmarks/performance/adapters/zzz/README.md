# zzz adapter

The manifest pins the official upstream zzz source. The pinned Tardy
dependency builds with ReleaseSafe, but its runtime currently panics while
creating a Windows socket. The adapter is therefore blocked on this host and
produces no benchmark number. Incremental streaming workloads remain
explicitly unsupported.
