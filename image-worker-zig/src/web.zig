const std = @import("std");
const w = @import("kokow");

const page = @embedFile("assets/images.html");
const css = @embedFile("assets/images.css");
const js = @embedFile("assets/images.js");

fn images(_: *w.Context) !w.Response {
    return w.Response.html(page);
}

fn stylesheet(_: *w.Context) !w.Response {
    return .{ .content_type = "text/css; charset=utf-8", .body = css };
}

fn script(_: *w.Context) !w.Response {
    return .{ .content_type = "application/javascript; charset=utf-8", .body = js };
}

pub fn main(init: std.process.Init) !void {
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    const port: u16 = if (args.len > 1) try std.fmt.parseInt(u16, args[1], 10) else 3008;
    var app = try w.Application.initWithOptions(init.gpa, .{
        .port = port,
        .config = .{ .max_body_bytes = 1024 * 1024, .max_workers = 2, .queue_capacity = 16 },
    });
    defer app.deinit();
    try app.get("/", images);
    try app.get("/images", images);
    try app.get("/assets/images.css", stylesheet);
    try app.get("/assets/images.js", script);
    std.log.info("KokoW native image web listening on http://127.0.0.1:{d}", .{port});
    try app.runWithSignals(init);
}
