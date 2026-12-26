//! Standalone Baz application for the KokoW Performance Lab.
const std = @import("std");
const web = @import("baz");

const template_body = "<main><h1>KokoW</h1><p>benchmark</p></main>";
const dynamic_body = "<main><h1>Koko &lt;performance&gt;</h1><p>A &amp; B</p><ul><li>&lt;alpha&gt;</li><li>βeta &amp; gamma</li></ul><footer>ok</footer></main>";
const alternate_dynamic_body = "<main><h1>Koko Ω</h1><p>C &lt; D</p><ul><li>ωmega &amp; delta</li></ul></main>";
const static_body = "<!doctype html><title>KokoW static</title>";
var sized_body: [1024 * 1024]u8 = @splat('x');

const Shared = struct {};
const Application = web.App(Shared);
const Context = Application.Context;

fn plaintext(ctx: *Context) !void {
    return ctx.response.text(200, "hello from kokow");
}

fn empty(ctx: *Context) !void {
    return ctx.response.text(200, "");
}

fn headers(ctx: *Context) !void {
    try ctx.response.header("x-kokow-perf", "present");
    return ctx.response.text(200, "headers-ok");
}

fn json(ctx: *Context) !void {
    return ctx.response.jsonValue(200, .{ .status = "ok" });
}

fn echo(ctx: *Context) !void {
    var body_storage: [1024 * 1024]u8 = undefined;
    const body = try ctx.request.body().copyTo(&body_storage);
    var digest: [32]u8 = undefined;
    std.crypto.hash.sha2.Sha256.hash(body, &digest, .{});
    const hex = std.fmt.bytesToHex(digest, .lower);
    return ctx.response.jsonValue(200, .{ .size = body.len, .sha256 = &hex });
}

fn notFound(ctx: *Context) !void {
    return ctx.response.text(404, "Not found");
}

fn parameter(ctx: *Context) !void {
    return ctx.response.text(200, ctx.param("id").?);
}

fn query(ctx: *Context) !void {
    const params = try ctx.request.query();
    return ctx.response.text(200, (params.firstRaw("value") orelse return ctx.response.text(400, "missing")).value_raw);
}

fn render(ctx: *Context) !void {
    return ctx.response.bytes(200, "text/html", template_body);
}

fn renderDynamic(ctx: *Context) !void {
    const params = try ctx.request.query();
    const variant = if (params.firstRaw("variant")) |value| value.value_raw else "alpha";
    const body = if (std.mem.eql(u8, variant, "omega")) alternate_dynamic_body else dynamic_body;
    return ctx.response.bytes(200, "text/html", body);
}

fn renderSized(ctx: *Context) !void {
    const raw = ctx.param("bytes") orelse return ctx.response.text(400, "missing size");
    const size = std.fmt.parseInt(usize, raw, 10) catch return ctx.response.text(400, "invalid size");
    if (size == 0 or size > sized_body.len) return ctx.response.text(400, "size out of range");
    return ctx.response.bytes(200, "text/html", sized_body[0..size]);
}

fn staticPage(ctx: *Context) !void {
    return ctx.response.bytes(200, "text/html", static_body);
}

fn streamBody(ctx: *Context, body: []const u8) !void {
    var response_stream = try ctx.response.stream(200, "text/html", .{});
    const midpoint = body.len / 2;
    try response_stream.writeAll(body[0..midpoint]);
    try response_stream.flush();
    try response_stream.writeAll(body[midpoint..]);
    try response_stream.finish();
}

fn stream(ctx: *Context) !void {
    return streamBody(ctx, template_body);
}

fn streamDynamic(ctx: *Context) !void {
    const params = try ctx.request.query();
    const variant = if (params.firstRaw("variant")) |value| value.value_raw else "alpha";
    const body = if (std.mem.eql(u8, variant, "omega")) alternate_dynamic_body else dynamic_body;
    return streamBody(ctx, body);
}

fn parsePort(init: std.process.Init) !u16 {
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    if (args.len < 2) return error.ExpectedPort;
    const raw = if (std.mem.eql(u8, args[1], "--port") and args.len > 2) args[2] else if (std.mem.startsWith(u8, args[1], "--port=")) args[1][7..] else args[1];
    return std.fmt.parseInt(u16, raw, 10);
}

pub fn main(init: std.process.Init) !void {
    const port = try parsePort(init);
    var shared: Shared = .{};
    const app = try Application.init(.{
        .allocator = init.gpa,
        .io = init.io,
        .shared = &shared,
        .server = .{ .port = port, .execution = .workers, .workers = 8, .connections = 128, .max_body = 1024 * 1024, .output_bytes = 256 * 1024, .max_response_bytes = 1024 * 1024, .memory_budget_bytes = 1024 * 1024 * 1024, .timeout_ms = 5000 },
        .response = .{ .body_bytes = 128 * 1024 },
    });
    defer app.deinit();
    try app.route("GET", "/health", json);
    try app.route("GET", "/plaintext", plaintext);
    try app.route("GET", "/empty", empty);
    try app.route("GET", "/headers", headers);
    try app.route("GET", "/json", json);
    try app.route("POST", "/echo", echo);
    try app.route("GET", "/does-not-exist", notFound);
    try app.route("GET", "/route/:id", parameter);
    try app.route("GET", "/query", query);
    try app.route("GET", "/render", render);
    try app.route("GET", "/render/dynamic", renderDynamic);
    try app.route("GET", "/render/size/:bytes", renderSized);
    try app.route("GET", "/static", staticPage);
    try app.route("GET", "/stream", stream);
    try app.route("GET", "/stream/dynamic", streamDynamic);
    try app.start();
    std.debug.print("READY port={d} backend={s} optimize={s}\n", .{ app.port(), web.backend_name, @tagName(@import("builtin").mode) });
    try app.run();
}
