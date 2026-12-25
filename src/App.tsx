import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  SkipForward,
  Sparkles,
  Heart,
  SunMedium,
  MoonStar,
  Globe,
  Snowflake,
  Plus,
  SlidersHorizontal,
  Share2,
  RotateCcw,
  Eye,
  EyeOff,
  Mail,
  Hand,
  Languages,
  Orbit,
  Trees,
} from 'lucide-react';
import {
  ActStage,
  CardConfig,
  ENVELOPE_PRESETS,
  MelodyId,
  MemoryPhoto,
  OrnamentKind,
  THEME_PRESETS,
  ThemeId,
  TreeMorphMode,
  WishOrnament,
} from './types';
import { MELODY_LABELS, t } from './utils/i18n';
import { decodeConfigFromHash } from './utils/urlState';
import { audioEngine } from './utils/audioEngine';
import { DEFAULT_MEMORIES } from './utils/defaultMemories';
import { EnvelopeAct } from './components/EnvelopeAct';
import { ChimneyGameAct } from './components/ChimneyGameAct';
import { ThreeChristmasScene } from './components/ThreeChristmasScene';
import { StudioDrawer } from './components/StudioDrawer';
import {
  ControlsInfoModal,
  HangWishModal,
  PolaroidLightbox,
  WishPopup,
} from './components/HudAndModals';

const MELODY_ORDER: MelodyId[] = ['silent-night', 'jingle-bells', 'we-wish'];

function computeCountdown() {
  const now = new Date();
  const isChristmasDay = now.getMonth() === 11 && now.getDate() === 25;
  if (isChristmasDay) {
    return { isToday: true, d: 0, h: 0, m: 0, s: 0 };
  }
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  const target = new Date(year, 11, 25, 0, 0, 0);
  const diff = Math.max(0, target.getTime() - now.getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return { isToday: false, d, h, m, s };
}

export default function App() {
  const initialHash = useMemo(() => decodeConfigFromHash(), []);
  const [config, setConfig] = useState<CardConfig>(initialHash.config);
  const [stage, setStage] = useState<ActStage>('envelope');
  const [morphMode, setMorphMode] = useState<TreeMorphMode>('tree');
  const [midnightGlow, setMidnightGlow] = useState(true);
  const [snowGlobe, setSnowGlobe] = useState(false);
  const [particleDensity, setParticleDensity] = useState(0.95);
  const [photos, setPhotos] = useState<MemoryPhoto[]>(DEFAULT_MEMORIES);
  const [zenMode, setZenMode] = useState(false);
  const [holdingBloom, setHoldingBloom] = useState(false);

  const [musicPlaying, setMusicPlaying] = useState(false);
  const [melodyIdx, setMelodyIdx] = useState(0);
  const [countdown, setCountdown] = useState(computeCountdown);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'letter' | 'scene' | 'photos' | 'share'>('letter');
  const [wishModalOpen, setWishModalOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [selectedOrnament, setSelectedOrnament] = useState<WishOrnament | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<MemoryPhoto | null>(null);

  const [fireworkTrigger, setFireworkTrigger] = useState(0);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const copy = t(config.locale);
  const theme = THEME_PRESETS[config.theme];
  const envPreset = ENVELOPE_PRESETS[config.envelope];
  const isLightHeader = stage === 'envelope' && !envPreset.isDark;

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(computeCountdown()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Keyboard shortcuts in 3D tree stage
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (stage !== 'tree') return;
      if (e.key.toLowerCase() === 'l') setMidnightGlow((v) => !v);
      if (e.key.toLowerCase() === 'g') {
        setSnowGlobe((v) => !v);
        audioEngine.playSnowShake();
      }
      if (e.key.toLowerCase() === 'z') setZenMode((v) => !v);
      if (e.key === ' ') {
        e.preventDefault();
        setShakeTrigger((v) => v + 1);
        audioEngine.playSnowShake();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage]);

  const handlePatchConfig = (patch: Partial<CardConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleEnterTree = (bonusOrnamentsCount = 0) => {
    setStage('tree');
    setMorphMode('tree');
    setMusicPlaying(audioEngine.isPlaying());
    if (bonusOrnamentsCount > 0) {
      window.setTimeout(() => {
        setFireworkTrigger((v) => v + 1);
        showToast(`${copy.bonusBurst} (+${bonusOrnamentsCount} ★)`);
      }, 650);
    }
  };

  const handleAddWish = (payload: {
    author: string;
    wish: string;
    kind: OrnamentKind;
    color: string;
  }) => {
    const newOrnament: WishOrnament = {
      id: `wish-${Date.now()}`,
      author: payload.author,
      wish: payload.wish,
      kind: payload.kind,
      color: payload.color,
      yNorm: 0.22 + Math.random() * 0.56,
      angle: Math.random() * Math.PI * 2,
      createdAt: Date.now(),
    };
    setConfig((prev) => ({
      ...prev,
      ornaments: [newOrnament, ...prev.ornaments].slice(0, 20),
    }));
    audioEngine.playHangOrnament();
    setFireworkTrigger((v) => v + 1);
    setMorphMode('tree');
    showToast(config.locale === 'zh' ? '你的祝福已挂上星光树 ✨' : 'Your wish is glowing on the tree!');
  };

  const handleToggleMusic = () => {
    const active = audioEngine.toggleMusic();
    setMusicPlaying(active);
  };

  const handleNextTrack = () => {
    const nextIdx = (melodyIdx + 1) % MELODY_ORDER.length;
    setMelodyIdx(nextIdx);
    const id = MELODY_ORDER[nextIdx];
    audioEngine.switchMelody(id);
    setMusicPlaying(true);
    showToast(MELODY_LABELS[id][config.locale]);
  };

  const openDrawer = (tab: 'letter' | 'scene' | 'photos' | 'share') => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const stageItems: Array<{ id: ActStage; label: string }> = [
    { id: 'envelope', label: copy.actEnvelope },
    { id: 'game', label: copy.actGame },
    { id: 'tree', label: copy.actTree },
  ];

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#070b14]">
      {/* === STAGE 1: ENVELOPE & LETTER === */}
      {stage === 'envelope' && (
        <EnvelopeAct
          config={config}
          onStartGame={() => setStage('game')}
          onSkipToTree={() => handleEnterTree(0)}
        />
      )}

      {/* === STAGE 2: 15s CHIMNEY DROP MINI-GAME === */}
      {stage === 'game' && (
        <ChimneyGameAct
          config={config}
          onComplete={(score) => handleEnterTree(score)}
        />
      )}

      {/* === STAGE 3: 3D AURORA PARTICLE TREE & SNOW GLOBE === */}
      {stage === 'tree' && (
        <div className="relative h-full w-full">
          <ThreeChristmasScene
            themeId={config.theme}
            morphMode={morphMode}
            midnightGlow={midnightGlow}
            snowGlobe={snowGlobe}
            particleDensity={particleDensity}
            ornaments={config.ornaments}
            photos={photos}
            fireworkTrigger={fireworkTrigger}
            shakeTrigger={shakeTrigger}
            onSelectOrnament={(o) => {
              audioEngine.playStarChime();
              setSelectedOrnament(o);
            }}
            onSelectPhoto={(p) => setSelectedPhoto(p)}
            onHoldScatterChange={(holding) => setHoldingBloom(holding)}
            canvasRefOut={canvasRef}
          />

          {/* Soft cinematic vignette */}
          <div className="vignette-soft absolute inset-0" />

          {/* Snow Globe Brass Plaque — tucked delicately above dock with clean gap! */}
          {snowGlobe && !zenMode && (
            <div className="pointer-events-none absolute bottom-[96px] sm:bottom-[104px] left-1/2 -translate-x-1/2 z-10 fade-in-up">
              <div className="rounded-full border border-[#e7be6a]/70 bg-gradient-to-b from-[#6e4b22]/90 to-[#3d2511]/95 px-4 py-0.5 shadow-lg">
                <span className="font-editorial italic text-xs tracking-[0.22em] text-[#ffe7ae]">
                  Nocturne Noël · 2026
                </span>
              </div>
            </div>
          )}

          {/* Left Editorial Title + Countdown Card */}
          {!zenMode && (
            <div className="pointer-events-none absolute left-4 top-14 sm:left-8 sm:top-20 z-20 max-w-[82vw] sm:max-w-xs space-y-1.5 sm:space-y-2.5 fade-in-up">
              <h1
                className="font-editorial italic text-3xl sm:text-5xl font-semibold leading-none tracking-tight drop-shadow-[0_6px_22px_rgba(0,0,0,0.55)]"
                style={{ color: theme.accentCss }}
              >
                Merry <span className="text-[#fff8ec] font-normal">Christmas</span>
              </h1>
              <p className="font-poetic text-[11px] sm:text-sm text-[#f4ead7]/85 drop-shadow">
                {config.headline}
              </p>

              {/* Countdown + Make Mine pill */}
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5">
                <div className="glass-dark flex items-center gap-1.5 sm:gap-2 rounded-full px-3 py-1 text-[10px] sm:text-[11px] text-[#f8efe0]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: theme.accentCss, boxShadow: `0 0 8px ${theme.accentCss}` }}
                  />
                  {countdown.isToday ? (
                    <span className="font-medium tracking-wider">{copy.countdownToday}</span>
                  ) : (
                    <span className="tabular-nums">
                      {copy.countdownLabel} {countdown.d}
                      {copy.countdownUnits[0]} {pad(countdown.h)}
                      {copy.countdownUnits[1]} {pad(countdown.m)}
                      {copy.countdownUnits[2]} {pad(countdown.s)}
                      {copy.countdownUnits[3]}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => openDrawer('share')}
                  className="glass-dark flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[10px] sm:text-[11px] hover:bg-white/15 transition-colors cursor-pointer"
                  style={{ color: theme.accentCss }}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{copy.makeMine}</span>
                </button>
              </div>
            </div>
          )}

          {/* Right Vertical Quick Theme & Utility Rail — compact on mobile so zero overlap! */}
          {!zenMode && (
            <div className="absolute right-2 sm:right-5 top-[44%] sm:top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5 sm:gap-2">
              {/* 4 Luxury Theme Color Swatches */}
              <div className="glass-dark flex flex-col gap-1.5 sm:gap-2 rounded-full p-1.5 sm:p-2">
                {(Object.keys(THEME_PRESETS) as ThemeId[]).map((tid) => {
                  const th = THEME_PRESETS[tid];
                  const active = config.theme === tid;
                  return (
                    <button
                      key={tid}
                      aria-label={config.locale === 'zh' ? th.nameZh : th.nameEn}
                      title={config.locale === 'zh' ? th.nameZh : th.nameEn}
                      onClick={() => {
                        handlePatchConfig({ theme: tid });
                        setFireworkTrigger((v) => v + 1);
                      }}
                      className={`h-5 w-5 sm:h-6 sm:w-6 rounded-full transition-transform cursor-pointer ${
                        active ? 'scale-115 ring-2 ring-white/90' : 'opacity-75 hover:opacity-100 hover:scale-105'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${th.swatch[0]}, ${th.swatch[2]})`,
                      }}
                    />
                  );
                })}
              </div>

              <button
                onClick={() => setWishModalOpen(true)}
                aria-label={copy.hangWish}
                title={copy.hangWish}
                className="glass-dark flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full hover:bg-white/15 transition-all cursor-pointer"
                style={{ color: theme.accentCss }}
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                onClick={() => openDrawer('photos')}
                aria-label={copy.photos}
                title={copy.photos}
                className="glass-dark flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/15 transition-all cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                onClick={() => setControlsOpen(true)}
                aria-label={copy.gestureBtn}
                title={copy.gestureBtn}
                className="glass-dark flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/15 transition-all cursor-pointer"
              >
                <Hand className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              <button
                onClick={() => setStage('envelope')}
                aria-label={copy.readLetterBtn}
                title={copy.readLetterBtn}
                className="glass-dark flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/15 transition-all cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>
          )}

          {/* Bottom Interactive Control Dock */}
          {!zenMode && (
            <div className="pointer-events-none absolute bottom-3 sm:bottom-5 inset-x-0 z-20 flex flex-col items-center gap-1.5 sm:gap-2 px-2">
              {/* Readable hint pill with soft translucent backing */}
              <div className="rounded-full bg-black/38 backdrop-blur-sm px-3 py-0.5 text-[10px] sm:text-[11px] text-[#f4e8d3]/85 tracking-wide text-center">
                {holdingBloom ? (
                  copy.treeHintScatter
                ) : (
                  <>
                    <span className="hidden sm:inline">{copy.treeHintDrag}</span>
                    <span className="sm:hidden">{copy.treeHintTouch}</span>
                    {` · ${config.ornaments.length} ${copy.wishCountLabel}`}
                  </>
                )}
              </div>

              <div className="pointer-events-auto glass-dark flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 rounded-full px-2 py-1.5 max-w-[97vw]">
                {/* Morph toggles */}
                <button
                  aria-label={copy.modeTree}
                  onClick={() => setMorphMode('tree')}
                  className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs transition-all cursor-pointer ${
                    morphMode === 'tree'
                      ? 'bg-white/15 text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                  style={morphMode === 'tree' ? { color: theme.accentCss, boxShadow: `inset 0 0 0 1px ${theme.accentCss}55` } : undefined}
                >
                  <Trees className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{copy.modeTree}</span>
                </button>
                <button
                  aria-label={copy.modeScatter}
                  onClick={() => setMorphMode('scatter')}
                  className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs transition-all cursor-pointer ${
                    morphMode === 'scatter'
                      ? 'bg-white/15 text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                  style={morphMode === 'scatter' ? { color: theme.accentCss, boxShadow: `inset 0 0 0 1px ${theme.accentCss}55` } : undefined}
                >
                  <Orbit className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{copy.modeScatter}</span>
                </button>
                <button
                  aria-label={copy.modeHeart}
                  onClick={() => setMorphMode('heart')}
                  className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs transition-all cursor-pointer ${
                    morphMode === 'heart'
                      ? 'bg-[#f495b5]/25 text-[#ffd5e4]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{copy.modeHeart}</span>
                </button>

                <span className="mx-0.5 h-4 w-px bg-white/15" />

                {/* Lights toggle (Guirlanda inspired!) */}
                <button
                  aria-label={midnightGlow ? copy.lightsOff : copy.lightsOn}
                  onClick={() => setMidnightGlow((v) => !v)}
                  className="flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 transition-all cursor-pointer"
                  style={midnightGlow ? { color: theme.accentCss } : undefined}
                >
                  {midnightGlow ? <MoonStar className="h-3.5 w-3.5" /> : <SunMedium className="h-3.5 w-3.5" />}
                  <span className="hidden md:inline">
                    {midnightGlow ? copy.lightsOff : copy.lightsOn}
                  </span>
                </button>

                {/* Snow Globe toggle & Shake */}
                <button
                  aria-label={copy.globeOn}
                  onClick={() => {
                    const next = !snowGlobe;
                    setSnowGlobe(next);
                    if (next) {
                      audioEngine.playSnowShake();
                      setShakeTrigger((v) => v + 1);
                    }
                  }}
                  className={`flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs transition-all cursor-pointer ${
                    snowGlobe ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10'
                  }`}
                  style={snowGlobe ? { color: theme.accentCss, boxShadow: `inset 0 0 0 1px ${theme.accentCss}55` } : undefined}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{copy.globeOn}</span>
                </button>

                <button
                  aria-label={copy.globeShake}
                  onClick={() => {
                    audioEngine.playSnowShake();
                    setShakeTrigger((v) => v + 1);
                  }}
                  title={copy.globeShake}
                  className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer"
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{copy.globeShake}</span>
                </button>

                <span className="mx-0.5 h-4 w-px bg-white/15" />

                {/* Customize & Share */}
                <button
                  aria-label={copy.customize}
                  onClick={() => openDrawer('letter')}
                  className="flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-xs text-white/85 hover:bg-white/10 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{copy.customize}</span>
                </button>
                <button
                  onClick={() => openDrawer('share')}
                  className="flex items-center gap-1 rounded-full px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-[#15110c] hover:scale-[1.03] transition-transform cursor-pointer"
                  style={{
                    background: `linear-gradient(135deg, ${theme.accentCss}, #fff1cc)`,
                  }}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{copy.share}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === UNIVERSAL TOP NAVIGATION BAR === */}
      {!zenMode && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3.5">
          {/* Brand mark */}
          <button
            onClick={() => setStage('envelope')}
            className={`pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer ${
              isLightHeader ? 'glass-light text-[#3f2c20]' : 'glass-dark text-[#f7efe0]'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5 text-[#eab85c]" />
            <span className="font-poetic font-medium tracking-wider">{copy.brand}</span>
            <span className="hidden sm:inline font-editorial italic opacity-70">
              · {copy.subtitle}
            </span>
          </button>

          {/* Center Act Stepper — compact 1/2/3 dots on mobile, full labels on desktop */}
          <nav
            className={`pointer-events-auto flex items-center gap-1 rounded-full p-1 text-xs ${
              isLightHeader ? 'glass-light text-[#4b3527]' : 'glass-dark text-white/80'
            }`}
          >
            {stageItems.map((item, idx) => {
              const active = stage === item.id;
              return (
                <button
                  key={item.id}
                  aria-label={item.label}
                  onClick={() => {
                    if (item.id === 'tree') handleEnterTree(0);
                    else setStage(item.id);
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 sm:px-3 py-1 transition-all cursor-pointer ${
                    active
                      ? isLightHeader
                        ? 'bg-[#8e2230] text-white'
                        : 'bg-white/15 text-white'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  style={
                    active && !isLightHeader
                      ? { color: theme.accentCss, boxShadow: `inset 0 0 0 1px ${theme.accentCss}44` }
                      : undefined
                  }
                >
                  <span className="text-[10px] opacity-80">{idx + 1}</span>
                  <span className="hidden md:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Music, Track, Locale, Zen */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div
              className={`flex items-center rounded-full p-1 ${
                isLightHeader ? 'glass-light text-[#3f2c20]' : 'glass-dark text-[#f6eedf]'
              }`}
            >
              <button
                aria-label={musicPlaying ? copy.musicOff : copy.musicOn}
                onClick={handleToggleMusic}
                title={musicPlaying ? copy.musicOff : copy.musicOn}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
              >
                {musicPlaying ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-65" />}
              </button>
              <button
                aria-label={copy.nextTrack}
                onClick={handleNextTrack}
                title={copy.nextTrack}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              aria-label={config.locale === 'zh' ? '切换语言' : 'Toggle language'}
              onClick={() =>
                handlePatchConfig({ locale: config.locale === 'zh' ? 'en' : 'zh' })
              }
              title="中文 / EN"
              className={`flex h-9 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium cursor-pointer ${
                isLightHeader ? 'glass-light text-[#3f2c20]' : 'glass-dark text-[#f6eedf]'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{config.locale === 'zh' ? 'EN' : '中'}</span>
            </button>

            {stage === 'tree' && (
              <button
                aria-label={copy.zen}
                onClick={() => setZenMode(true)}
                title={copy.zen}
                className="glass-dark flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:text-white cursor-pointer"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>
      )}

      {/* Zen Mode exit pill */}
      {zenMode && (
        <button
          onClick={() => setZenMode(false)}
          className="glass-dark fixed bottom-6 right-6 z-40 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs text-white/85 hover:text-white cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{copy.exitZen}</span>
        </button>
      )}

      {/* === MODALS & STUDIO DRAWER === */}
      <StudioDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        config={config}
        photos={photos}
        particleDensity={particleDensity}
        canvasRef={canvasRef}
        onChangeConfig={handlePatchConfig}
        onChangeDensity={setParticleDensity}
        onAddPhoto={(p) => setPhotos((prev) => [p, ...prev].slice(0, 8))}
        onResetPhotos={() => setPhotos(DEFAULT_MEMORIES)}
        onClose={() => setDrawerOpen(false)}
        onToast={showToast}
      />
      <HangWishModal
        open={wishModalOpen}
        locale={config.locale}
        onClose={() => setWishModalOpen(false)}
        onSubmit={handleAddWish}
      />
      <WishPopup
        ornament={selectedOrnament}
        locale={config.locale}
        onClose={() => setSelectedOrnament(null)}
      />
      <PolaroidLightbox
        photo={selectedPhoto}
        locale={config.locale}
        onClose={() => setSelectedPhoto(null)}
      />
      <ControlsInfoModal
        open={controlsOpen}
        locale={config.locale}
        onClose={() => setControlsOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 fade-in-up">
          <div className="glass-dark rounded-full border border-[#f5cf7a]/40 px-5 py-2 text-xs font-medium text-[#fff0c8] shadow-xl">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
