//! Pure pixel operations of the worker. Masks are one byte per pixel, 0 or 255.
const std = @import("std");

/// Half-open pixel rectangle.
pub const Box = struct { x1: usize, y1: usize, x2: usize, y2: usize };

/// Bilinear resize of interleaved `channels` pixels. When shrinking, the filter
/// widens to cover every source pixel, so thin strokes are not skipped over.
pub fn resize(allocator: std.mem.Allocator, source: []const u8, sw: usize, sh: usize, channels: usize, dw: usize, dh: usize) ![]u8 {
    const columns = try Weights.init(allocator, sw, dw);
    defer columns.deinit(allocator);
    const lines = try Weights.init(allocator, sh, dh);
    defer lines.deinit(allocator);
    const narrow = try allocator.alloc(f32, dw * sh * channels);
    defer allocator.free(narrow);
    for (0..sh) |y| for (0..dw) |x| for (0..channels) |channel| {
        var sum: f32 = 0;
        for (columns.of(x), columns.first[x]..) |weight, from| sum += weight * @as(f32, @floatFromInt(source[(y * sw + from) * channels + channel]));
        narrow[(y * dw + x) * channels + channel] = sum;
    };
    const output = try allocator.alloc(u8, dw * dh * channels);
    for (0..dh) |y| for (0..dw * channels) |x| {
        var sum: f32 = 0;
        for (lines.of(y), lines.first[y]..) |weight, from| sum += weight * narrow[from * dw * channels + x];
        output[y * dw * channels + x] = @intFromFloat(@round(std.math.clamp(sum, 0, 255)));
    };
    return output;
}

/// Source pixels and their shares for every destination pixel along one side.
const Weights = struct {
    first: []usize,
    count: []usize,
    values: []f32,
    stride: usize,

    fn init(allocator: std.mem.Allocator, from: usize, to: usize) !Weights {
        const scale = @as(f64, @floatFromInt(from)) / @as(f64, @floatFromInt(to));
        const support = @max(1.0, scale);
        const stride = @as(usize, @intFromFloat(@ceil(support))) * 2 + 1;
        const first = try allocator.alloc(usize, to);
        errdefer allocator.free(first);
        const count = try allocator.alloc(usize, to);
        errdefer allocator.free(count);
        const values = try allocator.alloc(f32, to * stride);
        for (0..to) |i| {
            const center = (@as(f64, @floatFromInt(i)) + 0.5) * scale;
            const low: usize = @intFromFloat(@max(0.0, @floor(center - support)));
            const high = @min(from, @as(usize, @intFromFloat(@ceil(center + support))));
            first[i] = low;
            count[i] = high - low;
            const row = values[i * stride ..][0 .. high - low];
            var total: f64 = 0;
            for (row, low..) |*value, x| {
                const weight = @max(0.0, 1.0 - @abs((@as(f64, @floatFromInt(x)) + 0.5 - center) / support));
                value.* = @floatCast(weight);
                total += weight;
            }
            for (row) |*value| value.* = @floatCast(value.* / total);
        }
        return .{ .first = first, .count = count, .values = values, .stride = stride };
    }

    fn of(self: Weights, i: usize) []const f32 {
        return self.values[i * self.stride ..][0..self.count[i]];
    }

    fn deinit(self: Weights, allocator: std.mem.Allocator) void {
        allocator.free(self.first);
        allocator.free(self.count);
        allocator.free(self.values);
    }
};

/// Grows every non-zero pixel into a square of `2 * radius + 1` pixels.
pub fn dilate(allocator: std.mem.Allocator, mask: []u8, width: usize, height: usize, radius: usize) !void {
    const rows = try allocator.alloc(u8, mask.len);
    defer allocator.free(rows);
    @memset(rows, 0);
    for (0..height) |y| for (0..width) |x| {
        if (mask[y * width + x] == 0) continue;
        @memset(rows[y * width + (x -| radius) .. y * width + @min(width, x + radius + 1)], 255);
    };
    @memset(mask, 0);
    for (0..height) |y| {
        for ((y -| radius)..@min(height, y + radius + 1)) |ty| {
            for (mask[ty * width ..][0..width], rows[y * width ..][0..width]) |*out, value| out.* |= value;
        }
    }
}

/// Selects the text of the detected `area` and returns the area grown to hold it.
/// A box can cover only part of a text line, so the selection goes on along the
/// line while more text is found within one line height of its ends.
pub fn selectLine(allocator: std.mem.Allocator, mask: []const u8, selected: []u8, width: usize, height: usize, area: Box) !Box {
    const reach = @min(area.x2 - area.x1, area.y2 - area.y1);
    const horizontal = area.x2 - area.x1 >= area.y2 - area.y1;
    var grown = area;
    var probe = area;
    while (try selectText(allocator, mask, selected, width, height, probe)) |found| {
        grown = unite(grown, found);
        probe = grown;
        if (horizontal) {
            probe.x1 -|= reach;
            probe.x2 = @min(width, probe.x2 + reach);
        } else {
            probe.y1 -|= reach;
            probe.y2 = @min(height, probe.y2 + reach);
        }
    }
    if (horizontal) bridgeGaps(selected, width, .{ .x1 = grown.x1, .y1 = area.y1, .x2 = grown.x2, .y2 = area.y2 }, reach);
    return grown;
}

/// Selects the columns of `band` that lie between selected columns at most `limit`
/// apart. The detector misses punctuation such as a colon between two words.
fn bridgeGaps(selected: []u8, width: usize, band: Box, limit: usize) void {
    var last: ?usize = null;
    for (band.x1..band.x2) |x| {
        const used = for (band.y1..band.y2) |y| {
            if (selected[y * width + x] != 0) break true;
        } else false;
        if (!used) continue;
        if (last) |from| {
            if (x - from - 1 <= limit) {
                for (band.y1..band.y2) |y| @memset(selected[y * width + from + 1 .. y * width + x], 255);
            }
        }
        last = x;
    }
}

/// Unselects thin straight rules, such as dimension lines and underlines, so
/// that erasing the text next to them leaves them untouched.
pub fn keepRules(pixels: []const u8, selected: []u8, width: usize, height: usize) void {
    // Longer than a stroke of body text.
    const length = 80;
    for (0..height) |y| {
        keepRuns(pixels, selected, y * width, 1, width, width, y, height, length);
    }
    for (0..width) |x| {
        keepRuns(pixels, selected, x, width, height, 1, x, width, length);
    }
}

/// Walks one row or column. `across` is the step to the neighbouring one, and
/// `index` of `count` says which one this is.
fn keepRuns(pixels: []const u8, selected: []u8, start: usize, along: usize, steps: usize, across: usize, index: usize, count: usize, length: usize) void {
    // A rule is at most this thick: both pixels this far away are background.
    const reach = 4;
    if (index < reach or index + reach >= count) return;
    var run: usize = 0;
    for (0..steps + 1) |i| {
        const thin = i < steps and blk: {
            const pos = start + i * along;
            const here = brightness(pixels, pos);
            const before = brightness(pixels, pos - reach * across) - here;
            const after = brightness(pixels, pos + reach * across) - here;
            break :blk (before > 40 and after > 40) or (before < -40 and after < -40);
        };
        if (thin) {
            run += 1;
            continue;
        }
        if (run >= length) {
            // A few pixels more on each side: inpainting right next to a rule
            // tends to draw a faint copy of it.
            for (i - run..i) |j| {
                const pos = start + j * along;
                for (0..reach) |offset| {
                    selected[pos - offset * across] = 0;
                    selected[pos + offset * across] = 0;
                }
            }
        }
        run = 0;
    }
}

fn brightness(pixels: []const u8, pos: usize) i32 {
    return @divTrunc(@as(i32, pixels[pos * 3]) + pixels[pos * 3 + 1] + pixels[pos * 3 + 2], 3);
}

/// Copies into `selected` every not yet selected 8-connected component of `mask`
/// that reaches into `area`. Returns the bounds of what was added, if anything.
fn selectText(allocator: std.mem.Allocator, mask: []const u8, selected: []u8, width: usize, height: usize, area: Box) !?Box {
    var added: ?Box = null;
    var stack = std.ArrayList(usize).empty;
    defer stack.deinit(allocator);
    for (area.y1..area.y2) |y| for (area.x1..area.x2) |x| {
        const start = y * width + x;
        if (mask[start] == 0 or selected[start] != 0) continue;
        selected[start] = 255;
        try stack.append(allocator, start);
        while (stack.pop()) |pos| {
            const px = pos % width;
            const py = pos / width;
            const pixel = Box{ .x1 = px, .y1 = py, .x2 = px + 1, .y2 = py + 1 };
            added = if (added) |bounds| unite(bounds, pixel) else pixel;
            for ((py -| 1)..@min(height, py + 2)) |ny| for ((px -| 1)..@min(width, px + 2)) |nx| {
                const next = ny * width + nx;
                if (mask[next] == 0 or selected[next] != 0) continue;
                selected[next] = 255;
                try stack.append(allocator, next);
            };
        }
    };
    return added;
}

fn unite(a: Box, b: Box) Box {
    return .{ .x1 = @min(a.x1, b.x1), .y1 = @min(a.y1, b.y1), .x2 = @max(a.x2, b.x2), .y2 = @max(a.y2, b.y2) };
}

/// Merges areas, in place, while two of them fit together within `limit` pixels
/// per side, so that neighbours share one inpainting run. Returns the new count.
pub fn mergeAreas(areas: []Box, limit: usize) usize {
    var count = areas.len;
    var merged = true;
    while (merged) {
        merged = false;
        var i: usize = 0;
        while (i < count) : (i += 1) {
            var j = i + 1;
            while (j < count) {
                const both = unite(areas[i], areas[j]);
                if (both.x2 - both.x1 <= limit and both.y2 - both.y1 <= limit) {
                    areas[i] = both;
                    count -= 1;
                    areas[j] = areas[count];
                    merged = true;
                } else j += 1;
            }
        }
    }
    return count;
}

test "dilate grows a pixel and stays inside the image" {
    var mask: [16]u8 = @splat(0);
    mask[0] = 255;
    try dilate(std.testing.allocator, &mask, 4, 4, 1);
    try std.testing.expectEqualSlices(u8, &.{ 255, 255, 0, 0, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, &mask);
}

test "selectLine follows a line over a small gap and leaves far text" {
    // One row of a 2 pixel high box: the gap at 4 is crossed, the one at 7..9 is not.
    const row = [_]u8{ 255, 255, 255, 255, 0, 255, 255, 0, 0, 0, 255, 0 };
    var mask: [24]u8 = @splat(0);
    @memcpy(mask[0..12], &row);
    var selected: [24]u8 = @splat(0);
    const area = try selectLine(std.testing.allocator, &mask, &selected, 12, 2, .{ .x1 = 1, .y1 = 0, .x2 = 3, .y2 = 2 });
    try std.testing.expectEqual(Box{ .x1 = 0, .y1 = 0, .x2 = 7, .y2 = 2 }, area);
    try std.testing.expectEqual(@as(u8, 0), selected[10]);
}

test "bridgeGaps fills a small gap only" {
    var selected = [_]u8{ 255, 0, 0, 255, 0, 0, 0, 0, 255 };
    bridgeGaps(&selected, 9, .{ .x1 = 0, .y1 = 0, .x2 = 9, .y2 = 1 }, 2);
    try std.testing.expectEqualSlices(u8, &.{ 255, 255, 255, 255, 0, 0, 0, 0, 255 }, &selected);
}

test "keepRules spares a long thin line and not a thick or short one" {
    const width = 100;
    const height = 40;
    var pixels: [width * height * 3]u8 = @splat(255);
    // Long thin rule on row 10, short stroke on row 20, thick bar on rows 26..37.
    @memset(pixels[10 * width * 3 ..][0 .. width * 3], 0);
    @memset(pixels[20 * width * 3 ..][0 .. 30 * 3], 0);
    @memset(pixels[26 * width * 3 .. 37 * width * 3], 0);
    var selected: [width * height]u8 = @splat(255);
    keepRules(&pixels, &selected, width, height);
    try std.testing.expectEqual(@as(u8, 0), selected[10 * width + 50]);
    try std.testing.expectEqual(@as(u8, 255), selected[20 * width + 10]);
    try std.testing.expectEqual(@as(u8, 255), selected[31 * width + 50]);
}

test "mergeAreas joins neighbours only" {
    var areas = [_]Box{
        .{ .x1 = 0, .y1 = 0, .x2 = 10, .y2 = 10 },
        .{ .x1 = 900, .y1 = 0, .x2 = 910, .y2 = 10 },
        .{ .x1 = 20, .y1 = 0, .x2 = 30, .y2 = 10 },
    };
    try std.testing.expectEqual(@as(usize, 2), mergeAreas(&areas, 100));
    try std.testing.expectEqual(Box{ .x1 = 0, .y1 = 0, .x2 = 30, .y2 = 10 }, areas[0]);
}

test "resize interpolates when growing and averages when shrinking" {
    const grown = try resize(std.testing.allocator, &.{ 0, 200 }, 2, 1, 1, 4, 1);
    defer std.testing.allocator.free(grown);
    try std.testing.expectEqualSlices(u8, &.{ 0, 50, 150, 200 }, grown);
    const shrunk = try resize(std.testing.allocator, &.{ 0, 0, 255, 0, 0, 0, 0, 0 }, 8, 1, 1, 2, 1);
    defer std.testing.allocator.free(shrunk);
    try std.testing.expect(shrunk[0] > 0);
}



/// Bounds of a binary user-painted mask. A completely selected image has no
/// surrounding pixels to reconstruct; reject it rather than inventing a blank background.
pub fn manualMaskBounds(mask: []const u8, width: usize, height: usize) !Box {
    if (width == 0 or height == 0 or width > 4096 or height > 4096 or width * height > 4 * 1024 * 1024)
        return error.InvalidMaskDimensions;
    if (mask.len != width * height) return error.InvalidMask;
    var area = Box{ .x1 = width, .y1 = height, .x2 = 0, .y2 = 0 };
    var selected_count: usize = 0;
    for (mask, 0..) |value, i| {
        if (value == 0) continue;
        if (value != 255) return error.InvalidMask;
        selected_count += 1;
        const x = i % width;
        const y = i / width;
        area.x1 = @min(area.x1, x);
        area.y1 = @min(area.y1, y);
        area.x2 = @max(area.x2, x + 1);
        area.y2 = @max(area.y2, y + 1);
    }
    if (selected_count == 0 or selected_count == mask.len) return error.InvalidMask;
    return area;
}

test "manual mask bounds validates disjoint regions and edges" {
    try std.testing.expectEqual(Box{ .x1 = 0, .y1 = 0, .x2 = 4, .y2 = 3 }, try manualMaskBounds(&.{ 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255 }, 4, 3));
    try std.testing.expectEqual(Box{ .x1 = 1, .y1 = 0, .x2 = 2, .y2 = 1 }, try manualMaskBounds(&.{ 0, 255, 0, 0 }, 2, 2));
    try std.testing.expectError(error.InvalidMask, manualMaskBounds(&.{ 0, 0, 0, 0 }, 2, 2));
    try std.testing.expectError(error.InvalidMask, manualMaskBounds(&.{ 255, 255, 255, 255 }, 2, 2));
    try std.testing.expectError(error.InvalidMask, manualMaskBounds(&.{ 0, 127, 0, 0 }, 2, 2));
    try std.testing.expectError(error.InvalidMask, manualMaskBounds(&.{ 255, 0 }, 2, 2));
    try std.testing.expectError(error.InvalidMaskDimensions, manualMaskBounds(&.{}, 0, 2));
}
