# Nhật ký dùng AI

*(Mẫu nhật ký chuẩn theo yêu cầu đề bài — bạn nhớ bổ sung/cập nhật thêm những lỗi thực tế bạn phát hiện và tự chỉnh sửa trong quá trình chơi thử trên trình duyệt trước khi nộp bài nhé!)*

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
|---|---|---|---|
| Thiết lập Graphify cho workspace | Antigravity | Cài `graphifyy`, cấu hình rule `.agents/rules/graphify.md` để AI truy vấn đồ thị codebase | Kiểm tra lại PATH trên Windows và thêm `graphify-out/` vào `.gitignore` để giữ repo nộp sạch |
| Kiến trúc Core & BFS Pathfinding | Antigravity | Viết `src/core/pathfinding.ts` và `src/core/engine.ts` (luật thoát bãi, khay 7 ô, hầm, thùng) | Phát hiện AI hiểu nhầm luật gốc cho xe thoát ra cả 4 hướng xung quanh; sửa lại đúng luật Car Match chỉ có **1 lối ra duy nhất phía dưới**, 3 hướng Trên/Trái/Phải có tường bao kín |
| Công cụ kiểm chứng màn (Solver) | Antigravity | Viết Best-First Search Solver (`src/core/solver.ts`) và CLI `tools/verify-levels.ts` | Thiếu `@types/node` khi `tsc` check thư mục `tools/` — đã cài bổ sung `@types/node` |
| Cân bằng độ khó 5 màn JSON | Antigravity | Sinh 5 file JSON màn chơi trong `public/levels/` và chạy Monte Carlo đo tỷ lệ thắng | Sau khi đổi sang luật 1 lối ra phía dưới, Solver phát hiện Màn 3 bị không thể giải (unsolvable) → thiết kế lại bố cục và kiểm chứng lại bằng Solver |
| Cơ chế Thùng gỗ (Crate) | Antigravity | Ban đầu chỉ làm thùng gỗ vỡ biến thành ô trống | Phát hiện sai luật Car Match gốc: thùng gỗ vỡ phải **sinh ra 1 chiếc xe có màu** từ trường `car` trong JSON; cập nhật `engine.ts`, validator đếm màu, và dùng Solver phát hiện + gỡ nút thắt HP ở Màn 5 |
| Renderer Canvas 2D & Web Audio | Antigravity | Vẽ xe top-down, animation chạy theo BFS, particle nổ match-3 và synth âm thanh | *(Chơi thử thực tế trên trình duyệt & ghi nhận chỉnh sửa của bạn tại đây)* |
