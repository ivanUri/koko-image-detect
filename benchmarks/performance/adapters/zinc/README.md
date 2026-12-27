# Zinc adapter

The manifest pins Zinc's current upstream and retains a standalone source
adapter for Linux/macOS. Zinc builds and serves the health/echo smoke on
macOS arm64 with Zig 0.17.1 ReleaseFast. The macOS quick run currently fails
the chunked echo/content-type contract and exceeds the 1 GiB RSS limit;
Windows IOCP remains unsupported.
