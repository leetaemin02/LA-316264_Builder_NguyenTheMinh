# Car Match – Traffic Puzzle (Web Prototype)

Bản dựng lại cơ chế chính của **Car Match – Traffic Puzzle** (Grand Games) trên nền tảng Web (**Vite + TypeScript + HTML5 Canvas 2D thuần**), gồm 5 màn chơi tăng độ khó, dữ liệu màn tách hoàn toàn thành JSON và công cụ Solver tự kiểm chứng khả năng giải & độ khó.

---

## Chạy cục bộ & Kiểm tra màn chơi

```bash
npm install
npm run dev            # Chạy game tại http://localhost:5173
npm run verify-levels  # Chạy Solver kiểm chứng toàn bộ màn chơi trong public/levels/
npm run build          # Build bản tĩnh vào dist/ (sẵn sàng deploy GitHub Pages / itch.io)
```

### Thêm màn chơi thứ 6 (không cần sửa code)
1. Tạo file `public/levels/level_06.json` theo cấu trúc của `level_01.json`..`level_05.json`.
2. Thêm 1 dòng khai báo vào `public/levels/index.json`.
3. Chạy `npm run verify-levels` để Solver tự kiểm tra tính hợp lệ (bội số 3 mỗi màu, không trùng ô) và chứng minh màn giải được.

---

## Trả lời 4 câu hỏi đề bài

### 1. Bạn chọn game nào, và vì sao?
- **Game chọn**: **Car Match – Traffic Puzzle** (Grand Games).
- **Lý do**:
  - Cơ chế lõi kết hợp hai vòng lặp rất rõ ràng và gây nghiện: **BFS tìm đường thoát khỏi bãi đỗ** (spatial puzzle) + **Match-3 trên khay giới hạn 7 ô** (resource management).
  - Rất phù hợp để tách sạch **Core Logic** (`src/core/`) khỏi **Renderer** (`src/render/`), giúp dùng chung 100% logic cho cả game chạy trên trình duyệt lẫn công cụ **Level Solver** kiểm chứng màn chơi.
  - Dễ mở rộng độ khó theo từng tầng cơ chế độc lập (Tường chắn → Hầm xe → Thùng gỗ phá hủy) mà không làm rối luật gốc.

### 2. Bạn làm được gì, chưa làm được gì?
- **Đã làm được**:
  - Cơ chế lõi chuẩn luật: chạm xe có đường trống nối xuống **lối thoát duy nhất ở cạnh dưới bãi đỗ** (3 mặt Trên / Trái / Phải bị tường bao kín), xe tự lái theo đường BFS ngắn nhất ra làn đường phía dưới rồi vào khay 7 ô (tự gom cạnh xe cùng màu), đủ 3 xe cùng màu tự nổ match-3; đầy 7 ô hoặc hết nước đi thì thua; dọn sạch xe thì thắng.
  - Cảm giác điều khiển mượt (60fps Canvas 2D, animation xe chạy uốn theo đường BFS, không khóa input khi xe trước đang bay, rung lắc khi xe bị chặn, particle nổ match-3/vỡ thùng, âm thanh Web Audio API không cần file ngoài, hỗ trợ ký hiệu trên mui xe cho người mù màu).
  - 5 màn chơi tách dữ liệu JSON 100% trong `public/levels/`, thêm màn mới không sửa code.
  - **Công cụ Solver (`src/core/solver.ts` + `npm run verify-levels`)**: dùng Best-First Search có state canonicalization để chứng minh mọi màn đều giải được, tìm số bước tối thiểu, đo tỷ lệ thắng ngẫu nhiên (Monte Carlo `n=300`), và tích hợp trực tiếp vào nút **💡 Gợi ý (Hint)** trong game.
  - Hỗ trợ **Hoàn tác (Undo)**, **Chơi lại (Restart)**, **Chuyển màn**, phím tắt `Z / R / H`.
- **Chưa làm được**:
  - Chưa có booster phụ như *Shuffle* hay *Magnet* như bản thương mại.
  - Chưa có hiệu ứng 3D/model xe chi tiết (ưu tiên hình khối 2.5D rõ ràng, phản hồi nhanh).
  - Chưa lưu tiến độ qua `localStorage` và chưa có trình biên tập màn chơi trực quan (Level Editor UI) ngay trên trình duyệt.

### 3. Màn 5 khó hơn màn 1 ở chỗ nào? Bạn tăng độ khó bằng cách nào?
Mỗi màn thêm **đúng một khái niệm mới** và tăng dần áp lực quản lý khay 7 ô (được đo kiểm bằng công cụ `npm run verify-levels` qua 300 lượt chơi ngẫu nhiên):

| Màn | Kích thước | Số xe / Màu | Cơ chế mới | Số bước tối thiểu (Solver) | Tỷ lệ thắng ngẫu nhiên (`n=300`) |
|---|---:|---:|---|---:|---:|
| **Màn 1 · Khởi động** | 5×5 | 15 xe · 4 màu | Chạm xe thoát xuống đáy → Match-3 ở khay 7 ô | 15 | **31.0%** |
| **Màn 2 · Mở lối** | 5×5 | 12 xe · 4 màu | **Tường chắn & thứ tự mở đường** | 12 | **98.3%** |
| **Màn 3 · Đường hầm** | 7×7 | 24 xe · 4 màu | **Hầm xe (Tunnel)** chứa hàng đợi xe ẩn | 24 | **59.7%** |
| **Màn 4 · Phá rào chắn** | 7×7 | 33 xe · 5 màu | **Thùng gỗ (Crate)** có HP, vỡ sinh ra 1 xe có màu | 33 | **0.0%** *(100% giải được)* |
| **Màn 5 · Giờ cao điểm** | 7×7 | 42 xe · 6 màu | **Tổng hợp** Tường + 4 Hầm + 9 Thùng + 6 màu | 42 | **0.0%** *(100% giải được)* |

Ở Màn 5, 6 màu bị trộn sâu sau các lớp thùng gỗ và hầm xe trong khi chỉ có 1 lối ra duy nhất ở cạnh dưới: bấm theo cảm tính gần như chắc chắn làm đầy khay 7 ô (0.7% thắng ngẫu nhiên), người chơi phải tính trước 2–3 bước để ưu tiên phá thùng đúng vị trí và khớp bộ 3 kịp thời.

### 4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?
1. **Level Editor trên web tích hợp Live Solver**: kéo thả xe/tường/hầm/thùng và bấm 1 nút để xem ngay màn có giải được không, tỷ lệ thắng ngẫu nhiên bao nhiêu, rồi xuất thẳng file JSON.
2. **Playtest & tinh chỉnh Game Feel**: test thực tế trên nhiều kích thước điện thoại thật, thêm *Shuffle/Magnet* booster, animation xe vào khay có độ nảy (spring easing) và chỉ báo đường thoát mờ khi giữ tay lên xe.
3. **Unit test tự động cho `src/core/`** (Vitest) bao phủ các edge case: 2 hầm cùng mở một lượt, thùng vỡ mở khóa nhiều xe, khay đầy đúng lúc match-3.

---

## Nguồn Asset
- Toàn bộ đồ họa (HTML5 Canvas 2D) và âm thanh (Web Audio API procedural synth) đều tự lập trình bằng code, **không sử dụng asset ngoài**.
