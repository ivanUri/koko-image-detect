//! Compiled route order used by immutable Runtime instances.
const std = @import("std");
const router = @import("router.zig");
const http = @import("../http/root.zig");

pub const Index = struct {
    allocator: std.mem.Allocator,
    order: []usize,
    exact: ?[]std.StringHashMapUnmanaged(usize),

    const method_count = @typeInfo(http.Method).@"enum".field_names.len;

    fn isStatic(pattern: []const u8) bool {
        var parts = std.mem.splitScalar(u8, pattern[1..], '/');
        while (parts.next()) |part| {
            if (part.len != 0 and (part[0] == ':' or part[0] == '*')) return false;
        }
        return true;
    }

    pub fn init(allocator: std.mem.Allocator, routes: []const router.Route) !Index {
        const order = try allocator.alloc(usize, routes.len);
        errdefer allocator.free(order);
        for (routes, 0..) |_, index| order[index] = index;
        var right = order.len;
        while (right > 1) {
            right -= 1;
            var index: usize = 0;
            while (index < right) : (index += 1) {
                const left_score = try router.specificity(routes[order[index]].pattern);
                const right_score = try router.specificity(routes[order[index + 1]].pattern);
                if (right_score > left_score) std.mem.swap(usize, &order[index], &order[index + 1]);
            }
        }

        // Small applications are faster with the sorted walk and do not need
        // the extra hash tables at all.
        if (routes.len < 32) return .{ .allocator = allocator, .order = order, .exact = null };

        const exact = try allocator.alloc(std.StringHashMapUnmanaged(usize), method_count);
        errdefer allocator.free(exact);
        for (exact) |*routes_for_method| routes_for_method.* = .empty;
        errdefer for (exact) |*routes_for_method| routes_for_method.deinit(allocator);
        for (routes, 0..) |route, route_index| {
            if (isStatic(route.pattern)) {
                try exact[@backingInt(route.method)].put(allocator, route.pattern, route_index);
            }
        }
        return .{ .allocator = allocator, .order = order, .exact = exact };
    }

    pub fn exactRoute(self: *const Index, method: http.Method, path: []const u8) ?usize {
        const exact = self.exact orelse return null;
        return exact[@backingInt(method)].get(path);
    }

    pub fn deinit(self: *Index) void {
        if (self.exact) |exact| {
            for (exact) |*routes_for_method| routes_for_method.deinit(self.allocator);
            self.allocator.free(exact);
        }
        self.allocator.free(self.order);
        self.* = undefined;
    }
};

test "compiled route index orders static routes before parameters and wildcards" {
    const handler = struct {
        fn run(_: *@import("../middleware/context.zig").Context) !@import("../http/root.zig").Response {
            return @import("../http/root.zig").Response.text("ok");
        }
    };
    const routes: []const router.Route = &.{
        .{ .method = .GET, .pattern = "/files/*path", .handler = handler.run },
        .{ .method = .GET, .pattern = "/files/:name", .handler = handler.run },
        .{ .method = .GET, .pattern = "/files/static", .handler = handler.run },
    };
    var index = try Index.init(std.testing.allocator, routes);
    defer index.deinit();
    try std.testing.expectEqual(@as(usize, 2), index.order[0]);
    try std.testing.expectEqual(@as(usize, 1), index.order[1]);
    try std.testing.expectEqual(@as(usize, 0), index.order[2]);
}
