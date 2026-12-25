import React, { useMemo, useState } from 'react';
import { Sparkles, Play, ArrowRight, RotateCcw } from 'lucide-react';
import { CardConfig, ENVELOPE_PRESETS } from '../types';
import { t } from '../utils/i18n';
import { audioEngine } from '../utils/audioEngine';

interface EnvelopeActProps {
  config: CardConfig;
  onStartGame: () => void;
  onSkipToTree: () => void;
}

type EnvelopePhase = 'sealed' | 'breaking' | 'letter';

const SHARDS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2 + (i % 3) * 0.14;
  const dist = 56 + (i % 4) * 28;
  return {
    id: i,
    dx: `${Math.round(Math.cos(angle) * dist)}px`,
    dy: `${Math.round(Math.sin(angle) * dist)}px`,
    rot: `${Math.round((i % 2 === 0 ? 1 : -1) * (120 + i * 25))}deg`,
    size: 6 + (i % 4) * 3,
    isGold: i % 3 === 0,
  };
});

export const EnvelopeAct: React.FC<EnvelopeActProps> = ({
  config,
  onStartGame,
  onSkipToTree,
}) => {
  const copy = t(config.locale);
  const preset = ENVELOPE_PRESETS[config.envelope];
  const [phase, setPhase] = useState<EnvelopePhase>('sealed');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const snowDots = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => ({
        id: i,
        left: `${(i * 19.3) % 100}%`,
        size: 3 + (i % 4) * 1.8,
        duration: `${10 + (i % 7) * 2.4}s`,
        delay: `${-(i * 1.3) % 12}s`,
        opacity: preset.isDark ? 0.65 : 0.85,
      })),
    [preset.isDark]
  );

  const handleOpenWax = () => {
    if (phase !== 'sealed') return;
    audioEngine.playWaxCrack();
    audioEngine.startMusic();
    setPhase('breaking');
    window.setTimeout(() => setPhase('letter'), 920);
  };

  const handleLetterMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 8, ry: px * 10 });
  };

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 py-16 transition-colors duration-700"
      style={{ background: preset.stageBg, color: preset.textColor }}
    >
      {/* Gentle drifting atmospheric snow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {snowDots.map((dot) => (
          <span
            key={dot.id}
            className="snow-css absolute rounded-full"
            style={{
              left: dot.left,
              top: '-12px',
              width: `${dot.size}px`,
              height: `${dot.size}px`,
              background: preset.isDark ? '#fff7e8' : 'rgba(255, 255, 255, 0.92)',
              opacity: dot.opacity,
              animationDuration: dot.duration,
              animationDelay: dot.delay,
              boxShadow: preset.isDark
                ? '0 0 6px rgba(255, 245, 224, 0.5)'
                : '0 0 8px rgba(255, 255, 255, 0.95), 0 1px 2px rgba(170, 146, 118, 0.14)',
              filter: dot.size > 5.5 ? 'blur(0.8px)' : undefined,
            }}
          />
        ))}
      </div>

      {/* Subtle warm radial spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: preset.isDark
            ? 'radial-gradient(circle at 50% 48%, rgba(242, 198, 120, 0.12), transparent 52%)'
            : 'radial-gradient(circle at 50% 45%, rgba(255, 255, 255, 0.65), transparent 60%)',
        }}
      />

      {/* SEALED / BREAKING ENVELOPE */}
      {phase !== 'letter' && (
        <div className="relative z-10 flex flex-col items-center gap-7">
          <div
            className="perspective-1600 group relative cursor-pointer select-none animate-float-gentle"
            onClick={handleOpenWax}
            role="button"
            tabIndex={0}
            aria-label={copy.tapWax}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleOpenWax()}
          >
            {/* Contact shadow */}
            <div
              className="absolute -bottom-8 left-1/2 h-10 w-[86%] -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-500"
              style={{
                background: preset.isDark ? 'rgba(0,0,0,0.62)' : 'rgba(92, 66, 40, 0.16)',
              }}
            />

            {/* Envelope body */}
            <div
              className={`relative h-[228px] w-[332px] sm:h-[268px] sm:w-[404px] rounded-[14px] ${preset.envelopeClass} shadow-[0_26px_70px_rgba(0,0,0,0.28)] transition-transform duration-700 ${
                phase === 'breaking' ? 'scale-[1.03] -translate-y-1' : 'group-hover:scale-[1.02]'
              }`}
              style={{
                border: preset.isDark
                  ? '1px solid rgba(242, 206, 130, 0.25)'
                  : '1px solid rgba(154, 128, 96, 0.26)',
              }}
            >
              {/* Gold foil inner liner revealed when flap lifts */}
              <div
                className="pointer-events-none absolute inset-[2px] overflow-hidden rounded-[12px]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 25%, #341724 0%, #1c0c14 60%, #12080d 100%)',
                  opacity: phase === 'breaking' ? 1 : 0,
                  transition: 'opacity 0.45s ease',
                }}
              >
                <div className="h-full w-full opacity-60 bg-[radial-gradient(circle_at_20%_30%,#f5d78c_1px,transparent_1.5px),radial-gradient(circle_at_72%_20%,#fff0c6_1.2px,transparent_1.8px),radial-gradient(circle_at_48%_60%,#e9c372_1px,transparent_1.5px),radial-gradient(circle_at_84%_72%,#f5d78c_1px,transparent_1.5px)] bg-[length:60px_60px]" />
              </div>

              {/* Peeking folded cream letter inside when opening */}
              <div
                className="absolute left-5 right-5 top-4 h-[78%] rounded-t-[8px] bg-[#fcf7ee] shadow-md transition-transform duration-700 ease-out"
                style={{
                  transform: phase === 'breaking' ? 'translateY(-36px)' : 'translateY(8px)',
                  opacity: phase === 'breaking' ? 1 : 0,
                  border: '1px solid rgba(182, 148, 92, 0.35)',
                }}
              >
                <div className="flex h-full flex-col items-center justify-start pt-5 text-[#7a5a3a]">
                  <span className="font-editorial italic text-lg tracking-wide">Merry Christmas</span>
                  <div className="mt-2 h-[1px] w-14 bg-[#c9a15d]/50" />
                </div>
              </div>

              {/* Bottom & Side Envelope Flaps */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full rounded-[14px]"
                viewBox="0 0 400 260"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 0 L200 144 L0 260 Z"
                  fill={preset.isDark ? 'rgba(0,0,0,0.16)' : 'rgba(130, 102, 72, 0.08)'}
                />
                <path
                  d="M400 0 L200 144 L400 260 Z"
                  fill={preset.isDark ? 'rgba(0,0,0,0.22)' : 'rgba(130, 102, 72, 0.11)'}
                />
                <path
                  d="M0 260 L200 124 L400 260 Z"
                  fill={preset.isDark ? 'rgba(255,220,170,0.05)' : 'rgba(255, 250, 240, 0.58)'}
                />
                <path
                  d="M0 260 L200 124 L400 260"
                  fill="none"
                  stroke={preset.isDark ? 'rgba(244, 210, 134, 0.16)' : 'rgba(148, 120, 86, 0.2)'}
                  strokeWidth="1"
                />
              </svg>

              {/* Top Flap — flips open in 3D */}
              <div
                className="preserve-3d absolute inset-x-0 top-0 h-[58%] origin-top transition-transform duration-700 ease-in-out"
                style={{
                  transform: phase === 'breaking' ? 'rotateX(176deg)' : 'rotateX(0deg)',
                  zIndex: phase === 'breaking' ? 1 : 4,
                }}
              >
                <svg className="h-full w-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.16)]" viewBox="0 0 400 152" preserveAspectRatio="none">
                  <path
                    d="M0 0 L400 0 L200 148 Z"
                    fill={preset.flapTint}
                    stroke={preset.isDark ? 'rgba(242, 206, 130, 0.26)' : 'rgba(148, 120, 86, 0.22)'}
                    strokeWidth="1"
                  />
                </svg>
              </div>

              {/* Delicate gold corner date */}
              <div className="pointer-events-none absolute right-5 bottom-3 z-[5] font-editorial italic text-xs tracking-[0.22em] opacity-80">
                {config.date}
              </div>

              {/* Embossed 3D Snowflake Wax Seal — outer wrapper handles centering so pulse never shifts position! */}
              <div className="pointer-events-none absolute left-1/2 top-[56.5%] z-10 -translate-x-1/2 -translate-y-1/2">
                <div
                  className={`flex h-[76px] w-[76px] items-center justify-center rounded-full transition-all duration-300 ${
                    phase === 'sealed' ? 'wax-pulse' : 'scale-0 opacity-0'
                  }`}
                  style={{
                    background: preset.waxBg,
                    border: `2px solid ${preset.waxRim}`,
                    boxShadow:
                      '0 12px 24px rgba(0,0,0,0.34), inset 0 3px 6px rgba(255,255,255,0.28), inset 0 -4px 8px rgba(0,0,0,0.35)',
                  }}
                >
                  {/* Organic wax lip ring */}
                  <div
                    className="flex h-[56px] w-[56px] items-center justify-center rounded-full border border-white/25"
                    style={{
                      boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.32)',
                    }}
                  >
                    <svg className="h-8 w-8 text-[#fff1cf]/95 drop-shadow-sm" viewBox="0 0 32 32" fill="none">
                      <path d="M16 4v24M4 16h24M7.5 7.5l17 17M24.5 7.5l-17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      <path d="M16 8l-2.5-2.5M16 8l2.5-2.5M16 24l-2.5 2.5M16 24l2.5 2.5M8 16l-2.5-2.5M8 16l-2.5 2.5M24 16l2.5-2.5M24 16l2.5 2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                      <circle cx="16" cy="16" r="2.2" fill="currentColor" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Wax crack shards + gold dust burst */}
              {phase === 'breaking' && (
                <div className="pointer-events-none absolute left-1/2 top-[56.5%] z-20">
                  {SHARDS.map((s) => (
                    <span
                      key={s.id}
                      className="shard-burst absolute rounded-full"
                      style={
                        {
                          width: `${s.size}px`,
                          height: `${s.size}px`,
                          marginLeft: `${-s.size / 2}px`,
                          marginTop: `${-s.size / 2}px`,
                          background: s.isGold ? '#f8de93' : preset.accentHex,
                          boxShadow: s.isGold ? '0 0 10px rgba(248, 222, 147, 0.9)' : 'none',
                          '--dx': s.dx,
                          '--dy': s.dy,
                          '--rot': s.rot,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recipient Pill CTA */}
          <div
            className={`fade-in-up flex flex-col items-center gap-1.5 rounded-full px-6 py-2.5 text-center transition-opacity ${
              preset.isDark ? 'glass-dark' : 'glass-light'
            }`}
          >
            <div className="font-poetic text-lg font-medium tracking-wide">
              {copy.forPrefix} {config.to}
            </div>
            <div className="flex items-center gap-1.5 text-xs opacity-75 tracking-widest uppercase">
              <Sparkles className="h-3.5 w-3.5" style={{ color: preset.accentHex }} />
              <span>{copy.tapWax}</span>
            </div>
          </div>
        </div>
      )}

      {/* OPENED 3D PARALLAX LETTER CARD */}
      {phase === 'letter' && (
        <div className="perspective-1600 fade-in-up relative z-10 flex w-full max-w-[600px] flex-col items-center gap-5">
          <div
            className="paper-grain relative w-full rounded-[18px] bg-[#fcf8f0] p-7 sm:p-10 text-[#33241a] shadow-[0_32px_90px_rgba(0,0,0,0.34)] transition-transform duration-200 ease-out"
            onMouseMove={handleLetterMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              border: '1px solid rgba(182, 146, 92, 0.42)',
            }}
          >
            {/* Delicate double gold inset border */}
            <div className="pointer-events-none absolute inset-3 rounded-[12px] border border-[#c7a05d]/35" />

            {/* Decorative corner stars */}
            <div className="pointer-events-none absolute left-5 top-5 text-[#c7a05d]/70 text-xs">✦</div>
            <div className="pointer-events-none absolute right-5 top-5 text-[#c7a05d]/70 text-xs">✦</div>
            <div className="pointer-events-none absolute left-5 bottom-5 text-[#c7a05d]/70 text-xs">✦</div>
            <div className="pointer-events-none absolute right-5 bottom-5 text-[#c7a05d]/70 text-xs">✦</div>

            <div className="relative z-10 flex flex-col gap-4">
              {/* Stamp & Date row */}
              <div className="flex items-center justify-between border-b border-[#c7a05d]/25 pb-3">
                <div>
                  <div className="font-editorial italic text-2xl sm:text-3xl font-semibold text-[#8e2230] leading-tight">
                    Merry Christmas
                  </div>
                  <div className="font-poetic text-xs tracking-[0.22em] text-[#8d6e4c] mt-0.5">
                    {config.headline}
                  </div>
                </div>
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-[#b0864a]/65 bg-[#f6eee0] text-[10px] font-medium text-[#8b2d36]">
                  <svg className="h-6 w-6 text-[#9c2a35]" viewBox="0 0 24 24" fill="none">
                    <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <circle cx="12" cy="12" r="2" fill="currentColor" />
                  </svg>
                  <span className="mt-0.5 tracking-widest text-[#8b6232]">12·25</span>
                </div>
              </div>

              {/* Greeting salutation */}
              <div className="font-poetic text-lg font-semibold text-[#472d1f]">
                {copy.forPrefix} {config.to}：
              </div>

              {/* Body paragraphs */}
              <div
                className="font-poetic text-[15px] sm:text-base leading-[1.95] text-[#4c382b] whitespace-pre-line"
                style={{ textWrap: 'pretty' } as React.CSSProperties}
              >
                {config.message}
              </div>

              {/* P.S. */}
              {config.ps.trim() && (
                <p className="mt-1 flex items-start gap-2 rounded-lg bg-[#f3eadb]/80 px-3.5 py-2.5 font-poetic text-xs sm:text-[13px] leading-relaxed text-[#7c5c3d]">
                  <span className="text-[#c79948] mt-0.5 shrink-0">✦</span>
                  <span>{config.ps}</span>
                </p>
              )}

              {/* Handwritten signature & date */}
              <div className="mt-2 flex items-end justify-between pt-2">
                <span className="text-xs tracking-[0.22em] text-[#9b7f5e]">{config.date}</span>
                <div className="text-right">
                  <div className="font-poetic italic text-xl sm:text-2xl tracking-[0.08em] text-[#8e2230]">
                    —— {config.from}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary & Secondary Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {config.enableGame ? (
              <>
                <button
                  onClick={() => {
                    audioEngine.playStarChime();
                    onStartGame();
                  }}
                  className="group flex items-center gap-2.5 rounded-full border border-[#f5d388]/45 bg-gradient-to-r from-[#7e1a27] via-[#9e2636] to-[#b53240] px-6 py-3 text-sm font-medium text-[#fff8ee] shadow-[0_12px_34px_rgba(126,26,39,0.42)] transition-all hover:scale-[1.03] hover:shadow-[0_16px_42px_rgba(158,38,54,0.52)] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{copy.playGameBtn}</span>
                </button>
                <button
                  onClick={() => {
                    audioEngine.playStarChime();
                    onSkipToTree();
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-5 py-3 text-xs sm:text-sm font-medium transition-all hover:scale-[1.02] cursor-pointer ${
                    preset.isDark
                      ? 'glass-dark text-[#f7ebd6] hover:bg-white/10'
                      : 'bg-white/75 border border-[#b48f5c]/35 text-[#5b3f28] hover:bg-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{copy.skipToTreeBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  audioEngine.playStarChime();
                  onSkipToTree();
                }}
                className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#1a6e59] via-[#2b8d72] to-[#d9aa52] px-7 py-3 text-sm font-medium text-white shadow-[0_12px_32px_rgba(26,110,89,0.42)] transition-all hover:scale-[1.03] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>{copy.gameEnterTree}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            onClick={() => setPhase('sealed')}
            className="flex items-center gap-1 text-xs opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{copy.replay}</span>
          </button>
        </div>
      )}
    </div>
  );
};
