# KokoW image localization

Bản mở rộng của KokoW dùng cho ảnh sản phẩm. Worker Zig và frontend native đều chạy bằng Zig, dùng ONNX Runtime native và model trong chính thư mục `models` của repository.

## Chạy nhanh

Từ PowerShell:

```powershell
cd F:\koko-image-detect
.\START_IMAGE_TOOL.ps1
```

Sau đó mở `http://localhost:3008/images`.

Luồng hiện tại là detect + LaMa erase-only, chưa dịch nội dung. Ảnh upload tối đa khoảng 25 MB. Dự án không còn phụ thuộc Python worker, React hoặc Next.js runtime.
