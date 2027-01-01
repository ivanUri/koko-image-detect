# KokoW Zig image worker

Native image worker dùng Zig, ONNX Runtime C API và stb_image/stb_image_write. Worker chỉ detect + LaMa erase-only, không phụ thuộc Python.

## Chạy

```powershell
.\start.ps1
```

API tương thích với frontend cũ:

- `GET /health`
- `POST /process` với JSON `{ filename, image_base64 }`

Model được đọc từ thư mục `models` ở root của repository.
