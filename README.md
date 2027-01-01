# KokoW

A native web framework written in Zig, and a product-image text removal tool
built on it. This is a development version (0.1.0-dev), not a production server.

## Product image tool

Removes text from product images: comic-text-detector finds it and LaMa fills
the area. It does not translate yet. Windows only.

Requirements:

- Zig 0.17.1
- ONNX Runtime 1.20.1 (win-x64), unpacked to
  `image-worker-zig/third_party/onnxruntime/onnxruntime-win-x64-1.20.1/`
- Models under the repository's `models\` directory:
  `comictextdetector.pt.onnx` and `lama\lama_fp32.onnx`

The launcher resolves the repository from `START_IMAGE_TOOL.ps1`; the worker
uses the local `models\` directory, so this clone is self-contained.

```powershell
.\START_IMAGE_TOOL.ps1
```

Then open <http://localhost:3008/images>. The web page is served on port 3008
and calls the worker on port 8788. Both listen on loopback only; the worker
accepts requests from any web origin, so stop it when you are not using it.

Run the image operation tests from `image-worker-zig/`:

```sh
zig build test
```

## Framework

The default build has no third-party runtime dependencies. KokoW exports a Zig
package module named `kokow`.

```zig
const std = @import("std");
const w = @import("kokow");

fn hello(ctx: *w.Context) !w.Response {
    return w.Response.json(ctx.allocator, .{ .hello = ctx.param("name").? });
}

const routes = [_]w.Route{
    .{ .method = .GET, .pattern = "/hello/:name", .handler = hello,
       .operation_id = "hello" },
};

pub fn main(init: std.process.Init) !void {
    const app = try w.App.init(&routes, &.{});
    const address = try std.Io.net.IpAddress.parse("127.0.0.1", 8080);
    try w.server.serve(init.io, init.gpa, address, app, .{});
}
```

```sh
zig build test
zig build fmt
zig build -Dwith-websocket=true websocket-check
```

TLS is not included; put a reverse proxy in front.

## Current state of the repository

The demo server, the `kokow` CLI, the integration tests, the IDL code
generators and the documentation folder have been removed. `koko-app/` still
refers to the removed generators and does not build.

See the [changelog](CHANGELOG.md) and the [MIT license](LICENSE).
