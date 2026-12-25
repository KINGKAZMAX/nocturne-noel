import React, { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles, ArrowRight, RotateCcw } from 'lucide-react';
import { CardConfig } from '../types';
import { t } from '../utils/i18n';
import { audioEngine } from '../utils/audioEngine';

interface ChimneyGameActProps {
  config: CardConfig;
  onComplete: (score: number) => void;
}

interface House {
  x: number;
  width: number;
  height: number;
  roofColor: string;
  wallColor: string;
  chimneyX: number; // relative center
  lit: number; // 0..1 glow when hit
  windowRows: number;
}

interface GiftDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  color: string;
  ribbon: string;
  done: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

const GAME_DURATION_SEC = 15;
const GIFT_COLORS = ['#d93b48', '#22876c', '#e6b24c', '#d86d98', '#4f8edb'];

export const ChimneyGameAct: React.FC<ChimneyGameActProps> = ({ config, onComplete }) => {
  const copy = t(config.locale);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [finished, setFinished] = useState(false);

  const stateRef = useRef({
    score: 0,
    combo: 0,
    elapsed: 0,
    finished: false,
    santaX: 0.12,
    santaDir: 1,
    santaSpeed: 0.25,
    sleighTrail: [] as Array<{ x: number; y: number; life: number }>,
    gifts: [] as GiftDrop[],
    sparks: [] as Spark[],
    texts: [] as FloatingText[],
    houses: [] as House[],
    snow: [] as Array<{ x: number; y: number; r: number; s: number; drift: number }>,
    stars: [] as Array<{ x: number; y: number; r: number; phase: number }>,
    lastDropAt: 0,
    shake: 0,
  });

  const buildWorld = (w: number, h: number) => {
    const houses: House[] = [];
    const count = w < 640 ? 4 : 6;
    const margin = w * 0.06;
    const span = (w - margin * 2) / count;
    const palettes = [
      { wall: '#3b4a62', roof: '#8f2d38' },
      { wall: '#4a3d52', roof: '#21574c' },
      { wall: '#55433b', roof: '#a34436' },
      { wall: '#344955', roof: '#9c7138' },
    ];
    for (let i = 0; i < count; i++) {
      const p = palettes[i % palettes.length];
      const hw = span * (0.72 + ((i * 37) % 10) * 0.015);
      const hh = Math.min(h * 0.24, 110 + ((i * 29) % 5) * 18);
      const hx = margin + i * span + (span - hw) / 2;
      houses.push({
        x: hx,
        width: hw,
        height: hh,
        roofColor: p.roof,
        wallColor: p.wall,
        chimneyX: hw * (i % 2 === 0 ? 0.72 : 0.28),
        lit: 0,
        windowRows: i % 2 === 0 ? 2 : 1,
      });
    }
    stateRef.current.houses = houses;

    if (stateRef.current.snow.length === 0) {
      stateRef.current.snow = Array.from({ length: 75 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.6,
        s: 28 + Math.random() * 52,
        drift: Math.random() * Math.PI * 2,
      }));
      stateRef.current.stars = Array.from({ length: 68 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.56,
        r: 0.7 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      }));
    }
  };

  const dropGift = () => {
    const s = stateRef.current;
    if (s.finished) return;
    const now = performance.now();
    if (now - s.lastDropAt < 180) return;
    s.lastDropAt = now;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const sx = s.santaX * w;
    const sy = Math.max(152, h * 0.28);

    audioEngine.playDropGift();
    s.gifts.push({
      x: sx,
      y: sy + 16,
      vx: s.santaDir * 28,
      vy: 60,
      rot: (Math.random() - 0.5) * 0.4,
      vrot: (Math.random() - 0.5) * 4.2,
      color: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)],
      ribbon: '#ffe59c',
      done: false,
    });
  };

  const resetGame = () => {
    const s = stateRef.current;
    s.score = 0;
    s.combo = 0;
    s.elapsed = 0;
    s.finished = false;
    s.gifts = [];
    s.sparks = [];
    s.texts = [];
    s.santaSpeed = 0.26;
    s.houses.forEach((h) => (h.lit = 0));
    setScore(0);
    setCombo(0);
    setTimeLeft(GAME_DURATION_SEC);
    setFinished(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        dropGift();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildWorld(w, h);
    };

    resize();
    window.addEventListener('resize', resize);

    const frame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const s = stateRef.current;

      if (!s.finished) {
        s.elapsed += dt;
        const rem = Math.max(0, GAME_DURATION_SEC - s.elapsed);
        setTimeLeft(Math.ceil(rem));
        if (rem <= 0) {
          s.finished = true;
          setFinished(true);
          audioEngine.playStarChime();
        }
      }

      // Move Santa back & forth smoothly
      const speedRamp = 1 + Math.min(0.55, s.elapsed * 0.032);
      s.santaX += s.santaDir * s.santaSpeed * speedRamp * dt;
      if (s.santaX > 0.9) {
        s.santaX = 0.9;
        s.santaDir = -1;
      } else if (s.santaX < 0.1) {
        s.santaX = 0.1;
        s.santaDir = 1;
      }

      const santaPx = s.santaX * w;
      const santaPy = Math.max(152, h * 0.28) + Math.sin(ts * 0.0038) * 9;

      // Golden stardust trail behind sleigh
      if (Math.random() < 0.72) {
        s.sleighTrail.push({
          x: santaPx - s.santaDir * 32,
          y: santaPy + (Math.random() - 0.5) * 14,
          life: 1,
        });
      }

      // Update gifts & forgiving chimney collisions
      const groundY = h - 46;
      for (const g of s.gifts) {
        if (g.done) continue;
        g.vy += 580 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vrot * dt;

        // Check chimney hitboxes
        for (const house of s.houses) {
          const cx = house.x + house.chimneyX;
          const roofTop = groundY - house.height - 32;
          const cy = roofTop + 6;
          if (Math.abs(g.x - cx) < 34 && g.y >= cy - 12 && g.y <= cy + 44) {
            g.done = true;
            house.lit = 1;
            s.score += 1;
            s.combo += 1;
            s.shake = 5;
            setScore(s.score);
            setCombo(s.combo);
            audioEngine.playChimneyHit(s.combo);

            // Burst sparks
            for (let k = 0; k < 18; k++) {
              const ang = (Math.PI * 2 * k) / 18 + Math.random() * 0.2;
              const spd = 80 + Math.random() * 140;
              s.sparks.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 70,
                life: 1,
                color: k % 2 === 0 ? '#ffe59c' : '#58f0c0',
                size: 2.2 + Math.random() * 3,
              });
            }
            s.texts.push({
              x: cx,
              y: cy - 16,
              text: s.combo >= 2 ? `+1 ★ x${s.combo}` : '+1 ★',
              life: 1,
              color: '#ffe89c',
            });
            break;
          }
        }

        if (!g.done && g.y > groundY + 12) {
          g.done = true;
          s.combo = 0;
          setCombo(0);
          // Soft snow puff
          for (let k = 0; k < 6; k++) {
            s.sparks.push({
              x: g.x,
              y: groundY,
              vx: (Math.random() - 0.5) * 90,
              vy: -30 - Math.random() * 55,
              life: 0.7,
              color: '#eaf4ff',
              size: 3,
            });
          }
        }
      }
      s.gifts = s.gifts.filter((g) => !g.done);

      // Decay FX
      s.sleighTrail.forEach((p) => (p.life -= dt * 1.4));
      s.sleighTrail = s.sleighTrail.filter((p) => p.life > 0);
      s.sparks.forEach((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 190 * dt;
        p.life -= dt * 1.35;
      });
      s.sparks = s.sparks.filter((p) => p.life > 0);
      s.texts.forEach((tx) => {
        tx.y -= 42 * dt;
        tx.life -= dt * 1.05;
      });
      s.texts = s.texts.filter((tx) => tx.life > 0);
      s.houses.forEach((ho) => {
        if (ho.lit > 0) ho.lit = Math.max(0.28, ho.lit - dt * 0.45);
      });
      s.shake = Math.max(0, s.shake - dt * 20);

      // --- RENDER ---
      ctx.save();
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Midnight Aurora Sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#040a18');
      sky.addColorStop(0.55, '#0c2035');
      sky.addColorStop(1, '#182b40');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft billowing aurora curtains — zero hard rectangular edges!
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let layer = 0; layer < 2; layer++) {
        const yBase = h * (0.2 + layer * 0.09);
        for (let x = 0; x < w; x += 26) {
          const edgeFade = Math.sin((x / w) * Math.PI);
          const wave =
            Math.sin(x * (0.0055 + layer * 0.002) + ts * (0.0008 + layer * 0.0003)) * 28 +
            Math.cos(x * 0.012 - ts * 0.0005) * 14;
          const cy = yBase + wave;
          const rad = ctx.createRadialGradient(x, cy, 4, x, cy, 92);
          const rgb = layer === 0 ? '28, 224, 174' : '102, 148, 255';
          rad.addColorStop(0, `rgba(${rgb}, ${0.14 * edgeFade})`);
          rad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = rad;
          ctx.fillRect(x - 92, cy - 92, 184, 184);
        }
      }
      ctx.restore();

      // Twinkling stars
      for (const st of s.stars) {
        const tw = 0.45 + 0.55 * Math.sin(ts * 0.0022 + st.phase);
        ctx.fillStyle = `rgba(255, 248, 226, ${tw})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing Moon
      const moonX = w * 0.84;
      const moonY = Math.max(88, h * 0.14);
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 96);
      moonGlow.addColorStop(0, 'rgba(255, 246, 210, 0.6)');
      moonGlow.addColorStop(1, 'rgba(255, 246, 210, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
      ctx.fill();

      // Far snowy mountains — smooth layered hills
      ctx.fillStyle = '#0e1d30';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 32) {
        const mh = Math.sin(x * 0.0042) * 58 + Math.cos(x * 0.011 + 1.2) * 26 + 98;
        ctx.lineTo(x, groundY - mh);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Pine silhouettes behind village
      ctx.fillStyle = '#0c272c';
      for (let i = 0; i < 16; i++) {
        const px = (i / 15) * w;
        const ph = 48 + (i % 4) * 18;
        ctx.beginPath();
        ctx.moveTo(px, groundY - ph - 18);
        ctx.lineTo(px - 18, groundY);
        ctx.lineTo(px + 18, groundY);
        ctx.closePath();
        ctx.fill();
      }

      // Sleigh trail
      for (const p of s.sleighTrail) {
        ctx.fillStyle = `rgba(255, 228, 152, ${p.life * 0.75})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2 * p.life, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Cozy Houses + Glowing Chimneys
      for (const ho of s.houses) {
        const hy = groundY - ho.height;
        const cx = ho.x + ho.chimneyX;

        // Chimney
        ctx.fillStyle = '#6c3c36';
        ctx.fillRect(cx - 14, hy - 34, 28, 36);
        // Glowing target beacon on chimney rim
        const beacon = ctx.createRadialGradient(cx, hy - 34, 2, cx, hy - 34, 34);
        beacon.addColorStop(0, ho.lit > 0.3 ? 'rgba(98, 255, 198, 0.85)' : 'rgba(255, 212, 118, 0.72)');
        beacon.addColorStop(1, 'rgba(255, 212, 118, 0)');
        ctx.fillStyle = beacon;
        ctx.beginPath();
        ctx.arc(cx, hy - 34, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#eef5ff';
        ctx.fillRect(cx - 17, hy - 38, 34, 7);

        // Walls
        ctx.fillStyle = ho.wallColor;
        ctx.fillRect(ho.x, hy, ho.width, ho.height);

        // Roof + Snow cap
        ctx.fillStyle = ho.roofColor;
        ctx.beginPath();
        ctx.moveTo(ho.x - 10, hy + 4);
        ctx.lineTo(ho.x + ho.width / 2, hy - 38);
        ctx.lineTo(ho.x + ho.width + 10, hy + 4);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#f2f7ff';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ho.x - 6, hy + 2);
        ctx.lineTo(ho.x + ho.width / 2, hy - 36);
        ctx.lineTo(ho.x + ho.width + 6, hy + 2);
        ctx.stroke();

        // Warm windows
        const winCount = ho.width > 95 ? 3 : 2;
        const winW = 16;
        const winH = 22;
        for (let row = 0; row < ho.windowRows; row++) {
          for (let col = 0; col < winCount; col++) {
            const wx = ho.x + (ho.width / (winCount + 1)) * (col + 1) - winW / 2;
            const wy = hy + 20 + row * 34;
            if (wy + winH > groundY - 34) continue;
            const glowAlpha = ho.lit > 0 ? 0.98 : 0.52 + 0.14 * Math.sin(ts * 0.002 + col + ho.x);
            ctx.fillStyle = `rgba(255, 218, 134, ${glowAlpha})`;
            ctx.fillRect(wx, wy, winW, winH);
            ctx.strokeStyle = 'rgba(40,28,20,0.45)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(wx, wy, winW, winH);
            // Cross muntins
            ctx.beginPath();
            ctx.moveTo(wx + winW / 2, wy);
            ctx.lineTo(wx + winW / 2, wy + winH);
            ctx.moveTo(wx, wy + winH / 2);
            ctx.lineTo(wx + winW, wy + winH / 2);
            ctx.stroke();
          }
        }
        // Cozy arched wooden door at ground level
        const dw = 22;
        const dh = 30;
        const dx = ho.x + ho.width / 2 - dw / 2;
        const dy = groundY - dh;
        ctx.fillStyle = '#5c3324';
        ctx.fillRect(dx, dy, dw, dh);
        ctx.fillStyle = '#f2cf78';
        ctx.beginPath();
        ctx.arc(dx + dw - 6, dy + dh / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        // Little wreath on door
        ctx.strokeStyle = '#257d5a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(dx + dw / 2, dy + 11, 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rolling curved ground snowbank
      const snowGround = ctx.createLinearGradient(0, groundY - 12, 0, h);
      snowGround.addColorStop(0, '#eef5fd');
      snowGround.addColorStop(1, '#bfd5ec');
      ctx.fillStyle = snowGround;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 28) {
        ctx.lineTo(x, groundY + Math.sin(x * 0.008) * 6);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Falling gifts
      for (const g of s.gifts) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.rot);
        ctx.fillStyle = g.color;
        ctx.fillRect(-11, -11, 22, 22);
        ctx.fillStyle = g.ribbon;
        ctx.fillRect(-2.5, -11, 5, 22);
        ctx.fillRect(-11, -2.5, 22, 5);
        ctx.restore();
      }

      // Draw Santa Sleigh + Rudolph
      ctx.save();
      ctx.translate(santaPx, santaPy);
      ctx.scale(s.santaDir, 1);

      // Golden runners
      ctx.strokeStyle = '#f4cb6a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-36, 16);
      ctx.quadraticCurveTo(0, 22, 28, 12);
      ctx.stroke();

      // Sleigh body
      ctx.fillStyle = '#c42e3b';
      ctx.beginPath();
      ctx.moveTo(-32, 10);
      ctx.lineTo(14, 10);
      ctx.quadraticCurveTo(22, -4, 10, -8);
      ctx.lineTo(-10, -2);
      ctx.quadraticCurveTo(-28, -14, -34, 4);
      ctx.closePath();
      ctx.fill();

      // Santa torso + hat
      ctx.fillStyle = '#d93844';
      ctx.beginPath();
      ctx.arc(-8, -8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe5cf';
      ctx.beginPath();
      ctx.arc(-7, -18, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d93844';
      ctx.beginPath();
      ctx.moveTo(-14, -20);
      ctx.lineTo(0, -20);
      ctx.lineTo(-12, -31);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-13, -31, 3, 0, Math.PI * 2);
      ctx.fill();

      // Reins
      ctx.strokeStyle = 'rgba(255, 226, 148, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(14, -2);
      ctx.lineTo(44, -4);
      ctx.stroke();

      // Rudolph silhouette
      ctx.fillStyle = '#8b573c';
      ctx.beginPath();
      ctx.ellipse(48, 0, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(59, -7, 6, 0, Math.PI * 2);
      ctx.fill();
      // Antlers
      ctx.strokeStyle = '#d2b48c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(58, -12);
      ctx.lineTo(54, -20);
      ctx.moveTo(60, -12);
      ctx.lineTo(63, -20);
      ctx.stroke();
      // Glowing red nose!
      const noseGlow = ctx.createRadialGradient(65, -7, 1, 65, -7, 12);
      noseGlow.addColorStop(0, '#ff4d5a');
      noseGlow.addColorStop(1, 'rgba(255, 77, 90, 0)');
      ctx.fillStyle = noseGlow;
      ctx.beginPath();
      ctx.arc(65, -7, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff3b4a';
      ctx.beginPath();
      ctx.arc(65, -7, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Sparks
      for (const p of s.sparks) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating score text — high-contrast luminous gold!
      for (const tx of s.texts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, tx.life);
        ctx.shadowColor = 'rgba(255, 218, 108, 0.9)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#fff3b8';
        ctx.font = '700 22px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }

      // Snowfall
      for (const fl of s.snow) {
        fl.y += fl.s * dt;
        fl.x += Math.sin(ts * 0.001 + fl.drift) * 14 * dt;
        if (fl.y > h) {
          fl.y = -6;
          fl.x = Math.random() * w;
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none cursor-pointer"
      onPointerDown={() => {
        if (!finished) dropGift();
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Top HUD counters */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex flex-col items-center gap-2 px-4">
        <div className="glass-dark flex items-center gap-5 rounded-full px-5 py-2 text-xs sm:text-sm">
          <div className="flex items-center gap-1.5 text-[#ffe196]">
            <Gift className="h-4 w-4" />
            <span>{copy.gameDeliveries}</span>
            <strong className="text-base tabular-nums text-white">{score}</strong>
          </div>
          {combo >= 2 && (
            <div className="flex items-center gap-1 text-[#5bf0c4] font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {copy.gameCombo} x{combo}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-white/80">
            <span>{copy.gameTime}</span>
            <strong className="text-base tabular-nums text-[#ffd67d]">{timeLeft}s</strong>
          </div>
        </div>
        {!finished && (
          <p className="text-center text-xs sm:text-[13px] text-[#f5ecd9]/85 drop-shadow">
            {copy.gameHint}
          </p>
        )}
      </div>

      {/* Progress bar tucked neatly inside snowbank + skip button */}
      {!finished && (
        <div className="absolute bottom-2.5 inset-x-0 z-20 flex flex-col items-center gap-2 px-4">
          <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-900/35 backdrop-blur-xs">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1fa882] to-[#f4bd52] transition-all duration-300"
              style={{ width: `${(timeLeft / GAME_DURATION_SEC) * 100}%` }}
            />
          </div>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onComplete(score)}
            className="glass-dark flex items-center gap-1.5 rounded-full px-4 py-1 text-xs text-white/90 hover:text-white transition-colors cursor-pointer"
          >
            <span>{copy.gameSkip}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Finished Celebration Overlay */}
      {finished && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="glass-dark fade-in-up flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl p-7 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#f6d27a] to-[#d94d58] text-white shadow-lg">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="font-poetic text-2xl font-semibold text-[#fff5e2]">
              {score > 0 ? copy.gameDoneTitle : copy.gameDoneZeroTitle}
            </h2>
            <div className="text-sm text-[#e8dcc8]/90 leading-relaxed">
              {score > 0 ? (
                <>
                  <span className="font-editorial text-4xl font-semibold text-[#ffd87a] mx-1">
                    {score}
                  </span>
                  {copy.gameDoneSub}
                </>
              ) : (
                <span>{copy.gameDoneZeroSub}</span>
              )}
            </div>
            <div className="mt-2 flex w-full flex-col gap-2.5">
              <button
                onClick={() => onComplete(Math.max(3, score))}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#1fa482] via-[#34c49c] to-[#e6bc65] py-3 text-sm font-semibold text-[#061510] shadow-lg transition-transform hover:scale-[1.02] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>{copy.gameEnterTree}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={resetGame}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 py-2.5 text-xs text-white/80 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{copy.gameReplay}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
