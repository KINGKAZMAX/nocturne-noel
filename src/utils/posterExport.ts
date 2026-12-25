import { CardConfig, THEME_PRESETS } from '../types';

export function exportGreetingPoster(
  config: CardConfig,
  canvasEl: HTMLCanvasElement | null
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const theme = THEME_PRESETS[config.theme];
      const W = 1080;
      const H = 1440;
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const ctx = out.getContext('2d');
      if (!ctx) return resolve(false);

      // Rich night backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, theme.skyTop);
      bg.addColorStop(0.55, theme.skyBottom);
      bg.addColorStop(1, '#05070e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Draw live WebGL/2D scene snapshot nicely centered & cropped
      if (canvasEl && canvasEl.width > 0 && canvasEl.height > 0) {
        const imgAspect = canvasEl.width / canvasEl.height;
        const boxX = 64;
        const boxY = 64;
        const boxW = W - 128;
        const boxH = 920;
        const boxAspect = boxW / boxH;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 28);
        ctx.clip();

        let drawW = boxW;
        let drawH = boxH;
        let dx = boxX;
        let dy = boxY;
        if (imgAspect > boxAspect) {
          drawH = boxH;
          drawW = boxH * imgAspect;
          dx = boxX - (drawW - boxW) / 2;
        } else {
          drawW = boxW;
          drawH = boxW / imgAspect;
          dy = boxY - (drawH - boxH) * 0.42;
        }
        ctx.drawImage(canvasEl, dx, dy, drawW, drawH);

        // Soft bottom fade so typography sits smoothly
        const fade = ctx.createLinearGradient(0, boxY + boxH - 220, 0, boxY + boxH);
        fade.addColorStop(0, 'rgba(6, 10, 18, 0)');
        fade.addColorStop(1, 'rgba(6, 10, 18, 0.72)');
        ctx.fillStyle = fade;
        ctx.fillRect(boxX, boxY + boxH - 220, boxW, 220);
        ctx.restore();

        // Thin gold editorial frame
        ctx.strokeStyle = 'rgba(244, 214, 152, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 28);
        ctx.stroke();
      }

      // Outer postcard hairline border
      ctx.strokeStyle = 'rgba(244, 214, 152, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      // Subtle snowflakes sparkle
      ctx.fillStyle = 'rgba(255, 248, 232, 0.55)';
      for (let i = 0; i < 42; i++) {
        const sx = 80 + Math.random() * (W - 160);
        const sy = 1000 + Math.random() * 360;
        const sr = 0.8 + Math.random() * 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Editorial title
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.accentCss;
      ctx.font = 'italic 600 58px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('Merry Christmas', W / 2, 1072);

      // Headline
      ctx.fillStyle = '#faf3e6';
      ctx.font = '500 32px "Noto Serif SC", "PingFang SC", serif';
      ctx.fillText(config.headline.slice(0, 26), W / 2, 1132);

      // Divider
      ctx.strokeStyle = 'rgba(244, 214, 152, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 90, 1168);
      ctx.lineTo(W / 2 + 90, 1168);
      ctx.stroke();

      // Short wrapped blessing excerpt
      const excerpt = config.message.replace(/\n+/g, ' ').slice(0, 72) + (config.message.length > 72 ? '…' : '');
      ctx.fillStyle = 'rgba(245, 236, 220, 0.85)';
      ctx.font = '300 24px "Noto Serif SC", "PingFang SC", serif';
      const maxCharsPerLine = 24;
      const lines: string[] = [];
      for (let i = 0; i < excerpt.length; i += maxCharsPerLine) {
        lines.push(excerpt.slice(i, i + maxCharsPerLine));
      }
      lines.slice(0, 3).forEach((line, idx) => {
        ctx.fillText(line, W / 2, 1218 + idx * 38);
      });

      // Recipient & signature
      ctx.fillStyle = theme.accentCss;
      ctx.font = '400 22px "Noto Serif SC", serif';
      ctx.fillText(`For ${config.to}  ·  From ${config.from}`, W / 2, 1344);

      ctx.fillStyle = 'rgba(235, 224, 204, 0.56)';
      ctx.font = '400 18px Inter, sans-serif';
      ctx.fillText(`${config.date}   |   Nocturne Noël · 星夜封笺`, W / 2, 1388);

      const url = out.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `nocturne-noel-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      resolve(true);
    } catch {
      resolve(false);
    }
  });
}

/** Downscales & strips EXIF metadata locally before turning uploaded image into data URL */
export function processUploadedPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Decode failed'));
      img.onload = () => {
        const maxSide = 768;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, w, h);
        // Re-encoding strips EXIF GPS/camera metadata automatically
        resolve(c.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
