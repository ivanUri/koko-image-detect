const std = @import("std");
const w = @import("kokow");
const c = @import("c.zig");
const ops = @import("imageops.zig");

const Page = struct { pixels: []u8, width: usize, height: usize };
const Box = ops.Box;
const Region = struct { box: Box, score: f32 };
const RequestPayload = struct { filename: []const u8, image_base64: []const u8 };
const MaskRequest = struct {
    image_base64: []const u8,
    mask_base64: []const u8,
    width: usize,
    height: usize,
};
const ResponsePayload = struct { filename: []const u8, mime: []const u8, image_base64: []const u8 };

const Processor = struct {
    detector: *c.KokoOrtModel,
    inpainter: *c.KokoOrtModel,

    fn process(self: *const Processor, allocator: std.mem.Allocator, encoded: []const u8) ![]u8 {
        const input_bytes = try decodeBase64(allocator, encoded);
        defer allocator.free(input_bytes);
        var width: c_int = 0;
        var height: c_int = 0;
        const decoded = c.koko_decode_image(input_bytes.ptr, @intCast(input_bytes.len), &width, &height) orelse return error.InvalidImage;
        defer c.koko_free_image(decoded);
        if (width <= 0 or height <= 0) return error.InvalidImage;
        const decoded_slice = @as([*]u8, @ptrCast(decoded))[0..@as(usize, @intCast(width)) * @as(usize, @intCast(height)) * 3];

        var page = try makePage(allocator, decoded_slice, @intCast(width), @intCast(height));
        defer allocator.free(page.pixels);
        try eraseDetectedText(self, allocator, &page);

        var png_len: c_int = 0;
        const encoded_png = c.koko_encode_png(page.pixels.ptr, @intCast(page.width), @intCast(page.height), &png_len) orelse return error.ImageEncodeFailed;
        defer c.koko_free_encoded(encoded_png);
        const png = @as([*]const u8, @ptrCast(encoded_png))[0..@as(usize, @intCast(png_len))];
        return encodeBase64(allocator, png);
    }
    /// Manual inpainting bypasses detection and never resizes the source patch.
    fn processMask(self: *const Processor, allocator: std.mem.Allocator, request: MaskRequest) ![]u8 {
        const width = request.width;
        const height = request.height;
        if (width == 0 or height == 0 or width > 4096 or height > 4096 or width * height > 4 * 1024 * 1024)
            return error.InvalidMaskDimensions;
        const mask = decodeBase64(allocator, request.mask_base64) catch |err| switch (err) { error.OutOfMemory => return err, else => return error.InvalidMask };
        defer allocator.free(mask);
        const area = try ops.manualMaskBounds(mask, width, height);
        const input = decodeBase64(allocator, request.image_base64) catch |err| switch (err) { error.OutOfMemory => return err, else => return error.InvalidImage };
        defer allocator.free(input);
        if (input.len == 0 or input.len > 18 * 1024 * 1024) return error.InvalidImage;
        var decoded_width: c_int = 0;
        var decoded_height: c_int = 0;
        // The UI sends a PNG crop; check its declared dimensions before native decode.
        const signature = [_]u8{ 137, 80, 78, 71, 13, 10, 26, 10 };
        if (input.len < 24 or !std.mem.eql(u8, input[0..8], &signature) or
            !std.mem.eql(u8, input[12..16], "IHDR") or
            std.mem.readInt(u32, input[16..20], .big) != width or
            std.mem.readInt(u32, input[20..24], .big) != height)
            return error.InvalidImage;
        const decoded = c.koko_decode_image(input.ptr, @intCast(input.len), &decoded_width, &decoded_height) orelse return error.InvalidImage;
        defer c.koko_free_image(decoded);
        if (decoded_width != @as(c_int, @intCast(width)) or decoded_height != @as(c_int, @intCast(height)))
            return error.InvalidImage;
        var page = Page{ .pixels = try allocator.dupe(u8, decoded[0 .. width * height * 3]), .width = width, .height = height };
        defer allocator.free(page.pixels);
        try inpaintArea(self.inpainter, allocator, &page, mask, area);
        var png_len: c_int = 0;
        const png = c.koko_encode_png(page.pixels.ptr, @intCast(width), @intCast(height), &png_len) orelse return error.ImageEncodeFailed;
        defer c.koko_free_encoded(png);
        if (png_len <= 0) return error.ImageEncodeFailed;
        return encodeBase64(allocator, png[0..@as(usize, @intCast(png_len))]);
    }

};

var processor: ?Processor = null;

fn health(ctx: *w.Context) !w.Response {
    return w.Response.json(ctx.allocator, .{ .ok = true, .service = "image-worker-zig", .mode = "erase-only" });
}

fn processImage(ctx: *w.Context) !w.Response {
    const parsed = ctx.request.parseJson(ctx.allocator, RequestPayload) catch
        return (try w.Response.json(ctx.allocator, .{ .@"error" = "invalid_json" })).withStatus(.bad_request);
    defer parsed.deinit();
    const active = processor orelse return (try w.Response.json(ctx.allocator, .{ .@"error" = "worker_not_ready" })).withStatus(.service_unavailable);
    const result = active.process(ctx.allocator, parsed.value.image_base64) catch |err| {
        std.log.err("image processing failed: {s}", .{@errorName(err)});
        return (try w.Response.json(ctx.allocator, .{ .@"error" = "processing_failed", .detail = @errorName(err) })).withStatus(.internal_server_error);
    };
    const response = ResponsePayload{ .filename = "localized.png", .mime = "image/png", .image_base64 = result };
    return w.Response.json(ctx.allocator, response);
}


fn processManualMask(ctx: *w.Context) !w.Response {
    const parsed = ctx.request.parseJson(ctx.allocator, MaskRequest) catch
        return (try w.Response.json(ctx.allocator, .{ .@"error" = "invalid_json" })).withStatus(.bad_request);
    defer parsed.deinit();
    const active = processor orelse return (try w.Response.json(ctx.allocator, .{ .@"error" = "worker_not_ready" })).withStatus(.service_unavailable);
    const result = active.processMask(ctx.allocator, parsed.value) catch |err| {
        std.log.err("manual inpainting failed: {s}", .{@errorName(err)});
        return switch (err) {
            error.InvalidMaskDimensions, error.InvalidMask, error.InvalidImage =>
                (try w.Response.json(ctx.allocator, .{ .@"error" = "invalid_mask_or_image", .detail = @errorName(err) })).withStatus(.bad_request),
            else => (try w.Response.json(ctx.allocator, .{ .@"error" = "inpainting_failed", .detail = @errorName(err) })).withStatus(.internal_server_error),
        };
    };
    return w.Response.json(ctx.allocator, ResponsePayload{ .filename = "erased.png", .mime = "image/png", .image_base64 = result });
}

fn makePage(allocator: std.mem.Allocator, source: []const u8, source_width: usize, source_height: usize) !Page {
    const longest = if (source_width > source_height) source_width else source_height;
    if (longest <= 4096) return .{ .pixels = try allocator.dupe(u8, source), .width = source_width, .height = source_height };
    const scale = 4096.0 / @as(f64, @floatFromInt(longest));
    const width = @max(@as(usize, 1), @as(usize, @intFromFloat(@round(@as(f64, @floatFromInt(source_width)) * scale))));
    const height = @max(@as(usize, 1), @as(usize, @intFromFloat(@round(@as(f64, @floatFromInt(source_height)) * scale))));
    return .{ .pixels = try ops.resize(allocator, source, source_width, source_height, 3, width, height), .width = width, .height = height };
}

/// Runs the detector on the `tile` part of the page. Appends its boxes in page
/// coordinates and raises `mask` where it sees text.
fn detectTile(self: *const Processor, allocator: std.mem.Allocator, page: *const Page, tile: Box, candidates: *std.ArrayList(Region), mask: []u8) !void {
    const width = tile.x2 - tile.x1;
    const height = tile.y2 - tile.y1;
    const crop = try allocator.alloc(u8, width * height * 3);
    defer allocator.free(crop);
    for (0..height) |y| @memcpy(crop[y * width * 3 ..][0 .. width * 3], page.pixels[((tile.y1 + y) * page.width + tile.x1) * 3 ..][0 .. width * 3]);

    const scale = 1024.0 / @as(f64, @floatFromInt(@max(width, height)));
    const scaled_width = @max(@as(usize, 1), @as(usize, @intFromFloat(@round(@as(f64, @floatFromInt(width)) * scale))));
    const scaled_height = @max(@as(usize, 1), @as(usize, @intFromFloat(@round(@as(f64, @floatFromInt(height)) * scale))));
    const detector_input = try allocator.alloc(f32, 3 * 1024 * 1024);
    defer allocator.free(detector_input);
    const scaled = try ops.resize(allocator, crop, width, height, 3, scaled_width, scaled_height);
    defer allocator.free(scaled);
    fillDetectorInput(scaled, scaled_width, scaled_height, detector_input);
    const blocks = try allocator.alloc(f32, 64512 * 7);
    defer allocator.free(blocks);
    const seg = try allocator.alloc(f32, 1024 * 1024);
    defer allocator.free(seg);
    var blocks_written: usize = 0;
    var seg_written: usize = 0;
    if (c.koko_ort_detect(self.detector, detector_input.ptr, blocks.ptr, blocks.len, &blocks_written, seg.ptr, seg.len, &seg_written) == 0) {
        std.log.err("detector: {s}", .{std.mem.span(c.koko_ort_last_error())});
        return error.DetectorFailed;
    }
    var i: usize = 0;
    while (i + 6 < blocks_written) : (i += 7) {
        const confidence = blocks[i + 4] * @max(blocks[i + 5], blocks[i + 6]);
        if (confidence < 0.15) continue;
        const cx = blocks[i] / @as(f32, @floatCast(scale));
        const cy = blocks[i + 1] / @as(f32, @floatCast(scale));
        const bw = blocks[i + 2] / @as(f32, @floatCast(scale));
        const bh = blocks[i + 3] / @as(f32, @floatCast(scale));
        const x1 = clampInt(@as(isize, @intFromFloat(@floor(cx - bw / 2))), width);
        const y1 = clampInt(@as(isize, @intFromFloat(@floor(cy - bh / 2))), height);
        const x2 = clampInt(@as(isize, @intFromFloat(@ceil(cx + bw / 2))), width);
        const y2 = clampInt(@as(isize, @intFromFloat(@ceil(cy + bh / 2))), height);
        if (x2 > x1 and y2 > y1) try candidates.append(allocator, .{ .box = .{ .x1 = tile.x1 + x1, .y1 = tile.y1 + y1, .x2 = tile.x1 + x2, .y2 = tile.y1 + y2 }, .score = confidence });
    }
    // The bottom and right of the detector input are padding; cut them off.
    const seg_pixels = try allocator.alloc(u8, scaled_width * scaled_height);
    defer allocator.free(seg_pixels);
    for (0..scaled_height) |y| for (0..scaled_width) |x| {
        seg_pixels[y * scaled_width + x] = floatToByte(seg[y * 1024 + x] * 255.0);
    };
    const tile_mask = try ops.resize(allocator, seg_pixels, scaled_width, scaled_height, 1, width, height);
    defer allocator.free(tile_mask);
    for (tile_mask) |*value| value.* = if (value.* > 64) 255 else 0;
    for (0..height) |y| {
        for (mask[(tile.y1 + y) * page.width + tile.x1 ..][0..width], tile_mask[y * width ..][0..width]) |*out, value| out.* |= value;
    }
}

fn eraseDetectedText(self: *const Processor, allocator: std.mem.Allocator, page: *Page) !void {
    var candidates = std.ArrayList(Region).empty;
    defer candidates.deinit(allocator);
    const mask = try allocator.alloc(u8, page.width * page.height);
    defer allocator.free(mask);
    @memset(mask, 0);
    // Small text fades out when the whole page is shrunk to the detector size,
    // so four overlapping tiles are looked at more closely as well.
    const tile_width = @max(1, page.width * 3 / 5);
    const tile_height = @max(1, page.height * 3 / 5);
    const right = page.width - tile_width;
    const bottom = page.height - tile_height;
    for ([_]Box{
        .{ .x1 = 0, .y1 = 0, .x2 = page.width, .y2 = page.height },
        .{ .x1 = 0, .y1 = 0, .x2 = tile_width, .y2 = tile_height },
        .{ .x1 = right, .y1 = 0, .x2 = page.width, .y2 = tile_height },
        .{ .x1 = 0, .y1 = bottom, .x2 = tile_width, .y2 = page.height },
        .{ .x1 = right, .y1 = bottom, .x2 = page.width, .y2 = page.height },
    }) |tile| try detectTile(self, allocator, page, tile, &candidates, mask);
    var used = try allocator.alloc(bool, candidates.items.len);
    defer allocator.free(used);
    @memset(used, false);
    var kept = std.ArrayList(Region).empty;
    defer kept.deinit(allocator);
    while (true) {
        var best: ?usize = null;
        for (candidates.items, 0..) |candidate, index| {
            if (!used[index] and (best == null or candidate.score > candidates.items[best.?].score)) best = index;
        }
        const index = best orelse break;
        used[index] = true;
        const current = candidates.items[index];
        try kept.append(allocator, current);
        for (candidates.items, 0..) |candidate, other| {
            if (!used[other] and iou(current.box, candidate.box) > 0.35) used[other] = true;
        }
    }
    try ops.dilate(allocator, mask, page.width, page.height, 10);

    const selected = try allocator.alloc(u8, mask.len);
    defer allocator.free(selected);
    @memset(selected, 0);
    const areas = try allocator.alloc(Box, kept.items.len);
    defer allocator.free(areas);
    for (kept.items, areas) |region, *area| {
        area.* = try ops.selectLine(allocator, mask, selected, page.width, page.height, withMargin(region.box, page));
    }
    ops.keepRules(page.pixels, selected, page.width, page.height);
    // 409 * 1.25 still fits the 512 pixel model input without downscaling.
    const count = ops.mergeAreas(areas, 409);
    for (areas[0..count]) |area| try inpaintArea(self.inpainter, allocator, page, selected, area);
}

fn fillDetectorInput(scaled: []const u8, width: usize, height: usize, output: []f32) void {
    @memset(output, 0);
    for (0..height) |y| for (0..width) |x| for (0..3) |channel| {
        output[channel * 1024 * 1024 + y * 1024 + x] = @as(f32, @floatFromInt(scaled[(y * width + x) * 3 + channel])) / 255.0;
    };
}

fn withMargin(box: Box, page: *const Page) Box {
    const short_side = @min(box.x2 - box.x1, box.y2 - box.y1);
    const margin = @as(usize, @intFromFloat(@round(0.25 * @as(f64, @floatFromInt(short_side)))));
    return .{ .x1 = box.x1 -| margin, .y1 = box.y1 -| margin, .x2 = @min(page.width, box.x2 + margin), .y2 = @min(page.height, box.y2 + margin) };
}

/// Inpaints all still selected pixels in the window around `area` and unselects them.
fn inpaintArea(model: *c.KokoOrtModel, allocator: std.mem.Allocator, page: *Page, selected: []u8, area: Box) !void {
    for (area.y1..area.y2) |y| {
        if (std.mem.indexOfScalar(u8, selected[y * page.width + area.x1 .. y * page.width + area.x2], 255) != null) break;
    } else return;
    const long_side = @max(area.x2 - area.x1, area.y2 - area.y1);
    const side = @max(@as(usize, 512), @as(usize, @intFromFloat(@round(1.25 * @as(f64, @floatFromInt(long_side))))));
    const center_x = area.x1 + area.x2;
    const center_y = area.y1 + area.y2;
    const wx = if (page.width <= side or center_x < side) 0 else @min((center_x - side) / 2, page.width - side);
    const wy = if (page.height <= side or center_y < side) 0 else @min((center_y - side) / 2, page.height - side);
    const window = Box{ .x1 = wx, .y1 = wy, .x2 = @min(page.width, wx + side), .y2 = @min(page.height, wy + side) };
    const ww = window.x2 - window.x1;
    const wh = window.y2 - window.y1;
    const local_mask = try allocator.alloc(u8, ww * wh);
    defer allocator.free(local_mask);
    for (0..wh) |y| {
        const row = selected[(window.y1 + y) * page.width + window.x1 ..][0..ww];
        @memcpy(local_mask[y * ww ..][0..ww], row);
        @memset(row, 0);
    }
    const pixels = try allocator.alloc(u8, ww * wh * 3);
    defer allocator.free(pixels);
    for (0..wh) |y| @memcpy(pixels[y * ww * 3 ..][0 .. ww * 3], page.pixels[((window.y1 + y) * page.width + window.x1) * 3 ..][0 .. ww * 3]);
    const small = try ops.resize(allocator, pixels, ww, wh, 3, 512, 512);
    defer allocator.free(small);
    const small_mask = try ops.resize(allocator, local_mask, ww, wh, 1, 512, 512);
    defer allocator.free(small_mask);
    const image_input = try allocator.alloc(f32, 3 * 512 * 512);
    defer allocator.free(image_input);
    const mask_input = try allocator.alloc(f32, 512 * 512);
    defer allocator.free(mask_input);
    for (0..512 * 512) |pos| {
        for (0..3) |channel| image_input[channel * 512 * 512 + pos] = @as(f32, @floatFromInt(small[pos * 3 + channel])) / 255.0;
        // Any covered pixel counts, so thin strokes do not vanish when scaled down.
        mask_input[pos] = if (small_mask[pos] > 0) 1.0 else 0.0;
    }
    const output = try allocator.alloc(f32, 3 * 512 * 512);
    defer allocator.free(output);
    if (c.koko_ort_inpaint(model, image_input.ptr, mask_input.ptr, output.ptr, output.len) == 0) {
        std.log.err("inpainting: {s}", .{std.mem.span(c.koko_ort_last_error())});
        return error.InpaintingFailed;
    }
    const filled = try allocator.alloc(u8, 512 * 512 * 3);
    defer allocator.free(filled);
    for (0..512 * 512) |pos| {
        for (0..3) |channel| filled[pos * 3 + channel] = floatToByte(output[channel * 512 * 512 + pos]);
    }
    const restored = try ops.resize(allocator, filled, 512, 512, 3, ww, wh);
    defer allocator.free(restored);
    for (local_mask, 0..) |value, pos| {
        if (value == 0) continue;
        const dst = ((window.y1 + pos / ww) * page.width + window.x1 + pos % ww) * 3;
        @memcpy(page.pixels[dst..][0..3], restored[pos * 3 ..][0..3]);
    }
}

fn clampInt(value: isize, limit: usize) usize {
    if (value < 0) return 0;
    if (@as(usize, @intCast(value)) > limit) return limit;
    return @intCast(value);
}

fn iou(a: Box, b: Box) f32 {
    const x1 = @max(a.x1, b.x1);
    const y1 = @max(a.y1, b.y1);
    const x2 = @min(a.x2, b.x2);
    const y2 = @min(a.y2, b.y2);
    if (x2 <= x1 or y2 <= y1) return 0;
    const intersection = @as(f32, @floatFromInt((x2 - x1) * (y2 - y1)));
    const area_a = @as(f32, @floatFromInt((a.x2 - a.x1) * (a.y2 - a.y1)));
    const area_b = @as(f32, @floatFromInt((b.x2 - b.x1) * (b.y2 - b.y1)));
    return intersection / (area_a + area_b - intersection);
}

fn floatToByte(value: f32) u8 {
    const clipped = @max(0.0, @min(255.0, value));
    return @intFromFloat(@round(clipped));
}

fn decodeBase64(allocator: std.mem.Allocator, value: []const u8) ![]u8 {
    const size = try std.base64.standard.Decoder.calcSizeForSlice(value);
    const output = try allocator.alloc(u8, size);
    errdefer allocator.free(output);
    try std.base64.standard.Decoder.decode(output, value);
    return output;
}

fn encodeBase64(allocator: std.mem.Allocator, value: []const u8) ![]u8 {
    const size = std.base64.standard.Encoder.calcSize(value.len);
    const output = try allocator.alloc(u8, size);
    _ = std.base64.standard.Encoder.encode(output, value);
    return output;
}

pub fn main(init: std.process.Init) !void {
    const detector = c.koko_ort_create("F:\\manga-translation\\models\\comictextdetector.pt.onnx") orelse return error.DetectorModelUnavailable;
    defer c.koko_ort_destroy(detector);
    const inpainter = c.koko_ort_create("F:\\manga-translation\\models\\lama\\lama_fp32.onnx") orelse return error.InpaintingModelUnavailable;
    defer c.koko_ort_destroy(inpainter);
    processor = .{ .detector = detector, .inpainter = inpainter };
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    const port: u16 = if (args.len > 1) try std.fmt.parseInt(u16, args[1], 10) else 8787;
    var app = try w.Application.initWithOptions(init.gpa, .{ .port = port, .config = .{ .max_body_bytes = 25 * 1024 * 1024, .max_workers = 1, .queue_capacity = 8, .read_timeout_ms = 120000, .write_timeout_ms = 120000, .shutdown_timeout_ms = 5000 } });
    defer app.deinit();
    try app.get("/health", health);
    try app.post("/process", processImage);
    try app.post("/inpaint", processManualMask);
    try app.withCors(.{ .allow_origin = "*", .allow_methods = "GET, POST, OPTIONS", .allow_headers = "content-type" });
    std.log.info("KokoW Zig image worker listening on http://127.0.0.1:{d}", .{port});
    try app.runWithSignals(init);
}

