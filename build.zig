const std = @import("std");

pub fn build(b: *std.Build) !void {
    const target = b.standardTargetOptions(.{});
    const optimize = b.standardOptimizeOption(.{});
    const mod = b.addModule("kokow", .{
        .root_source_file = b.path("src/root.zig"),
        .target = target,
        .optimize = optimize,
    });

    const tests = b.addTest(.{ .root_module = mod });
    const run_tests = b.addRunArtifact(tests);
    b.step("test", "Run framework unit tests").dependOn(&run_tests.step);

    if (b.option(bool, "with-websocket", "Enable the pinned Koko WebSocket transport adapter") orelse false) {
        const websocket = try b.dependencyLazy("koko_websocket", .{ .target = target, .optimize = optimize });
        const adapter_module = b.createModule(.{
            .root_source_file = b.path("src/runtime/websocket.zig"),
            .target = target,
            .optimize = optimize,
            .imports = &.{.{ .name = "websocket", .module = websocket.module("websocket") }},
        });
        const adapter = b.addTest(.{ .root_module = adapter_module });
        const run_adapter = b.addRunArtifact(adapter);
        const check = b.step("websocket-check", "Exercise the optional Koko WebSocket adapter");
        check.dependOn(&run_adapter.step);
    }

    const fmt = b.addFmt(.{
        .paths = b.pathList(&.{
            "src",
            "build.zig",
            "build.zig.zon",
        }),
        .check = true,
    });
    b.step("fmt", "Check Zig formatting").dependOn(&fmt.step);
}
