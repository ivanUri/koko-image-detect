const std = @import("std");

pub fn build(b: *std.Build) void {
    const target = b.standardTargetOptions(.{});
    const optimize = b.standardOptimizeOption(.{});
    const kokow = b.createModule(.{
        .root_source_file = b.path("../src/root.zig"),
        .target = target,
        .optimize = optimize,
    });
    const root = b.createModule(.{
            .root_source_file = b.path("src/main.zig"),
            .target = target,
            .optimize = optimize,
            .link_libc = true,
            .imports = &.{.{ .name = "kokow", .module = kokow }},
    });
    const exe = b.addExecutable(.{
        .name = "kokow-image-worker",
        .root_module = root,
    });
    const ort_root = "third_party/onnxruntime/onnxruntime-win-x64-1.20.1";
    root.addIncludePath(b.path("third_party"));
    root.addIncludePath(b.path(ort_root ++ "/include"));
    root.addCSourceFile(.{ .file = b.path("third_party/image_native.c") });
    root.addCSourceFile(.{ .file = b.path("third_party/ort_native.c") });
    root.addObjectFile(b.path(ort_root ++ "/lib/onnxruntime.lib"));
    b.installArtifact(exe);
    const dll = b.addInstallFileWithDir(b.path(ort_root ++ "/lib/onnxruntime.dll"), .bin, "onnxruntime.dll");
    b.getInstallStep().dependOn(&dll.step);
    const run = b.addRunArtifact(exe);
    run.step.dependOn(b.getInstallStep());
    run.addPassthruArgs();
    b.step("run", "Run the native Zig image worker").dependOn(&run.step);

    const web = b.addExecutable(.{
        .name = "kokow-image-web",
        .root_module = b.createModule(.{
            .root_source_file = b.path("src/web.zig"),
            .target = target,
            .optimize = optimize,
            .imports = &.{.{ .name = "kokow", .module = kokow }},
        }),
    });
    b.installArtifact(web);
    const web_run = b.addRunArtifact(web);
    web_run.step.dependOn(b.getInstallStep());
    web_run.addPassthruArgs();
    b.step("web", "Run the native Zig image frontend").dependOn(&web_run.step);

    const tests = b.addTest(.{ .root_module = b.createModule(.{
        .root_source_file = b.path("src/imageops.zig"),
        .target = target,
        .optimize = optimize,
    }) });
    b.step("test", "Run the image operation tests").dependOn(&b.addRunArtifact(tests).step);
}
