import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Mail,
  Sparkles,
  Image as ImageIcon,
  Share2,
  Copy,
  Check,
  Download,
  Upload,
  RotateCcw,
} from 'lucide-react';
import {
  CardConfig,
  ENVELOPE_PRESETS,
  EnvelopeStyleId,
  MemoryPhoto,
  THEME_PRESETS,
  ThemeId,
} from '../types';
import { t } from '../utils/i18n';
import { buildShareUrl } from '../utils/urlState';
import { exportGreetingPoster, processUploadedPhoto } from '../utils/posterExport';

interface StudioDrawerProps {
  open: boolean;
  initialTab?: 'letter' | 'scene' | 'photos' | 'share';
  config: CardConfig;
  photos: MemoryPhoto[];
  particleDensity: number;
  canvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onChangeConfig: (patch: Partial<CardConfig>) => void;
  onChangeDensity: (v: number) => void;
  onAddPhoto: (p: MemoryPhoto) => void;
  onResetPhotos: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const StudioDrawer: React.FC<StudioDrawerProps> = ({
  open,
  initialTab = 'letter',
  config,
  photos,
  particleDensity,
  canvasRef,
  onChangeConfig,
  onChangeDensity,
  onAddPhoto,
  onResetPhotos,
  onClose,
  onToast,
}) => {
  const copy = t(config.locale);
  const [tab, setTab] = useState<'letter' | 'scene' | 'photos' | 'share'>(initialTab);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const shareUrl = open ? buildShareUrl(config) : '';

  useEffect(() => {
    if (!open || tab !== 'share') return;
    QRCode.toDataURL(shareUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#101828', light: '#fff9ef' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, tab, shareUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onToast(copy.copied);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast(shareUrl.slice(0, 60) + '…');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    const ok = await exportGreetingPoster(config, canvasRef.current);
    setExporting(false);
    if (ok) onToast(config.locale === 'zh' ? '海报已导出下载！' : 'Poster PNG saved!');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processUploadedPhoto(file);
      onAddPhoto({
        id: `custom-${Date.now()}`,
        titleZh: file.name.replace(/\.[^.]+$/, '').slice(0, 12) || '冬日回忆',
        titleEn: file.name.replace(/\.[^.]+$/, '').slice(0, 14) || 'Winter Memory',
        date: config.date,
        captionZh: '你上传的专属圣诞回忆照片（已于本地端侧移除 EXIF 信息）。',
        captionEn: 'Your custom winter memory (EXIF metadata stripped locally).',
        src: dataUrl,
        isCustom: true,
      });
      onToast(config.locale === 'zh' ? '已添加到 3D 拍立得相册！' : 'Added to Polaroid gallery!');
    } catch {
      onToast(config.locale === 'zh' ? '图片读取失败，请重试' : 'Could not read image');
    }
    e.target.value = '';
  };

  const tabs = [
    { id: 'letter' as const, label: copy.tabLetter, Icon: Mail },
    { id: 'scene' as const, label: copy.tabScene, Icon: Sparkles },
    { id: 'photos' as const, label: copy.tabPhotos, Icon: ImageIcon },
    { id: 'share' as const, label: copy.tabShare, Icon: Share2 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="glass-dark flex h-full w-full max-w-[400px] flex-col border-l border-[#f4d89e]/18 text-[#f7f0e3]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#f5cf7a]" />
            <h2 className="font-poetic text-lg font-medium tracking-wide">{copy.studioTitle}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label={copy.close}
            className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-4 gap-1 border-b border-white/10 p-2">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-all cursor-pointer ${
                tab === id
                  ? 'bg-[#f4ce7c]/20 text-[#ffe29e] border border-[#f4ce7c]/35'
                  : 'text-white/65 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {tab === 'letter' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5 text-xs text-white/75">
                  <span>{copy.fieldTo}</span>
                  <input
                    value={config.to}
                    maxLength={32}
                    onChange={(e) => onChangeConfig({ to: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#f4ce7c]/70"
                  />
                </label>
                <label className="space-y-1.5 text-xs text-white/75">
                  <span>{copy.fieldFrom}</span>
                  <input
                    value={config.from}
                    maxLength={32}
                    onChange={(e) => onChangeConfig({ from: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#f4ce7c]/70"
                  />
                </label>
              </div>
              <label className="block space-y-1.5 text-xs text-white/75">
                <span>{copy.fieldHeadline}</span>
                <input
                  value={config.headline}
                  maxLength={64}
                  onChange={(e) => onChangeConfig({ headline: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#f4ce7c]/70"
                />
              </label>
              <label className="block space-y-1.5 text-xs text-white/75">
                <span>{copy.fieldMessage}</span>
                <textarea
                  rows={5}
                  maxLength={500}
                  value={config.message}
                  onChange={(e) => onChangeConfig({ message: e.target.value })}
                  className="w-full resize-none rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm leading-relaxed text-white outline-none focus:border-[#f4ce7c]/70"
                />
              </label>
              <div className="grid grid-cols-1 gap-3">
                <label className="space-y-1.5 text-xs text-white/75">
                  <span>{copy.fieldPs}</span>
                  <input
                    value={config.ps}
                    maxLength={140}
                    onChange={(e) => onChangeConfig({ ps: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#f4ce7c]/70"
                  />
                </label>
                <label className="space-y-1.5 text-xs text-white/75">
                  <span>{copy.fieldDate}</span>
                  <input
                    value={config.date}
                    maxLength={24}
                    onChange={(e) => onChangeConfig({ date: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#f4ce7c]/70"
                  />
                </label>
              </div>
              <div className="space-y-2">
                <div className="text-xs text-white/75">{copy.fieldEnvelope}</div>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(ENVELOPE_PRESETS) as EnvelopeStyleId[]).map((eid) => {
                    const ep = ENVELOPE_PRESETS[eid];
                    const active = config.envelope === eid;
                    return (
                      <button
                        key={eid}
                        onClick={() => onChangeConfig({ envelope: eid })}
                        className={`rounded-xl border px-2.5 py-2.5 text-xs transition-all cursor-pointer ${
                          active
                            ? 'border-[#f4ce7c] bg-[#f4ce7c]/18 text-[#ffe5a6]'
                            : 'border-white/12 bg-white/5 text-white/75 hover:border-white/30'
                        }`}
                      >
                        <div
                          className="mx-auto mb-1.5 h-5 w-5 rounded-full border border-white/40"
                          style={{ background: ep.waxBg }}
                        />
                        {config.locale === 'zh' ? ep.nameZh : ep.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex items-center justify-between rounded-xl border border-white/12 bg-white/5 px-3.5 py-3 text-xs cursor-pointer">
                <span className="text-white/85">{copy.fieldEnableGame}</span>
                <input
                  type="checkbox"
                  checked={config.enableGame}
                  onChange={(e) => onChangeConfig({ enableGame: e.target.checked })}
                  className="h-4 w-4 accent-[#f0c566]"
                />
              </label>
            </>
          )}

          {tab === 'scene' && (
            <>
              <div className="space-y-2.5">
                <div className="text-xs text-white/75">{copy.fieldTheme}</div>
                <div className="space-y-2">
                  {(Object.keys(THEME_PRESETS) as ThemeId[]).map((tid) => {
                    const th = THEME_PRESETS[tid];
                    const active = config.theme === tid;
                    return (
                      <button
                        key={tid}
                        onClick={() => onChangeConfig({ theme: tid })}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#f4ce7c] bg-white/12 shadow-md'
                            : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.08]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-medium text-white">
                            {config.locale === 'zh' ? th.nameZh : th.nameEn}
                          </div>
                          <div className="text-[11px] text-white/60 mt-0.5">
                            {config.locale === 'zh' ? th.tagZh : th.tagEn}
                          </div>
                        </div>
                        <div className="flex items-center -space-x-1.5">
                          {th.swatch.map((col, idx) => (
                            <span
                              key={idx}
                              className="h-5 w-5 rounded-full border border-white/40"
                              style={{ background: col }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/80">{copy.fieldParticles}</span>
                  <span className="tabular-nums text-[#ffe096]">
                    {Math.round(particleDensity * 9600)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.45}
                  max={1}
                  step={0.05}
                  value={particleDensity}
                  onChange={(e) => onChangeDensity(Number(e.target.value))}
                  className="w-full accent-[#f2c96c]"
                />
              </div>
            </>
          )}

          {tab === 'photos' && (
            <>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#f4ce7c]/45 bg-[#f4ce7c]/[0.06] px-4 py-6 text-center transition-colors hover:bg-[#f4ce7c]/[0.12]">
                <Upload className="h-6 w-6 text-[#f5cf7a]" />
                <span className="text-xs font-medium text-[#fff2d4]">{copy.uploadPhoto}</span>
                <span className="text-[11px] text-white/60">{copy.uploadHint}</span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>

              <div className="grid grid-cols-2 gap-3">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    className="overflow-hidden rounded-xl border border-white/12 bg-[#faf4e8] p-1.5 text-[#3f2e22]"
                  >
                    <img src={p.src} alt={p.titleZh} className="h-24 w-full rounded-lg object-cover" />
                    <div className="mt-1 truncate text-center font-poetic text-xs">
                      {config.locale === 'zh' ? p.titleZh : p.titleEn}
                    </div>
                  </div>
                ))}
              </div>

              {photos.some((p) => p.isCustom) && (
                <button
                  onClick={onResetPhotos}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 py-2 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{copy.resetPhotos}</span>
                </button>
              )}
            </>
          )}

          {tab === 'share' && (
            <>
              <div className="rounded-2xl border border-[#f4ce7c]/28 bg-white/[0.04] p-4 space-y-3">
                <div className="text-sm font-medium text-[#ffe3a1]">{copy.shareLinkTitle}</div>
                <p className="text-xs leading-relaxed text-white/70">{copy.shareLinkDesc}</p>
                <div className="truncate rounded-xl bg-black/35 px-4 py-2.5 text-[10.5px] font-mono text-white/85">
                  {shareUrl}
                </div>
                <button
                  onClick={handleCopy}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#d49d44] to-[#f4d482] py-2.5 text-sm font-semibold text-[#1b1206] shadow-lg transition-transform hover:scale-[1.02] cursor-pointer"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? copy.copied : copy.copyLink}</span>
                </button>
              </div>

              {qrDataUrl && (
                <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                  <img src={qrDataUrl} alt="QR Code" className="h-48 w-48 rounded-2xl bg-white p-2.5 shadow-md" />
                  <span className="text-xs text-white/65">{copy.qrHint}</span>
                </div>
              )}

              <button
                onClick={handleExport}
                disabled={exporting}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[#f4ce7c]/45 bg-[#f4ce7c]/15 py-3 text-sm font-medium text-[#ffe6aa] hover:bg-[#f4ce7c]/25 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>{exporting ? copy.exporting : copy.exportPoster}</span>
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
