pub const KokoOrtModel = opaque {};

pub extern fn koko_decode_image(data: [*]const u8, len: c_int, width: *c_int, height: *c_int) ?[*]u8;
pub extern fn koko_free_image(data: [*]u8) void;
pub extern fn koko_encode_png(rgb: [*]const u8, width: c_int, height: c_int, len: *c_int) ?[*]u8;
pub extern fn koko_free_encoded(data: [*]u8) void;

pub extern fn koko_ort_create(model_path: [*:0]const u8) ?*KokoOrtModel;
pub extern fn koko_ort_destroy(model: *KokoOrtModel) void;
pub extern fn koko_ort_last_error() [*:0]const u8;
pub extern fn koko_ort_detect(model: *KokoOrtModel, input: [*]const f32, blocks: [*]f32, blocks_capacity: usize, blocks_written: *usize, seg: [*]f32, seg_capacity: usize, seg_written: *usize) c_int;
pub extern fn koko_ort_inpaint(model: *KokoOrtModel, image: [*]const f32, mask: [*]const f32, output: [*]f32, output_capacity: usize) c_int;
