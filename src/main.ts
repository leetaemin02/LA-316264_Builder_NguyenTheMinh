import './style.css';
import { GameController } from './ui/gameController.ts';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Không tìm thấy phần tử #game-canvas');
}

const controller = new GameController(canvas);
controller.init().catch((err) => {
  console.error(err);
  const banner = document.getElementById('mechanic-banner');
  if (banner) {
    banner.textContent = `Lỗi khởi chạy game: ${err instanceof Error ? err.message : String(err)}`;
    banner.classList.add('warning');
  }
});
