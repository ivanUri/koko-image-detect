const std = @import("std");

pub fn build(b: *std.Build) void {
    const target = b.standardTargetOptions(.{});
    const optimize = b.standardOptimizeOption(.{});
    const baz = b.dependency("baz", .{ .target = target, .optimize = optimize });
    const exe = b.addExecutable(.{
        .name = "baz-perf-server",
        .root_module = b.createModule(.{
            .root_source_file = b.path("server.zig"),
            .target = target,
            .optimize = optimize,
            .imports = &.{.{ .name = "baz", .module = baz.module("baz") }},
        }),
    });
    b.installArtifact(exe);
    const run = b.addRunArtifact(exe);
    run.addPassthruArgs();
    b.step("run", "Run the Baz Performance Lab adapter").dependOn(&run.step);
}
