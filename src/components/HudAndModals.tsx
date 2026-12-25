import React, { useState } from 'react';
import {
  X,
  Star,
  Heart,
  Bell,
  Circle,
  Sparkles,
} from 'lucide-react';
import {
  Locale,
  MemoryPhoto,
  ORNAMENT_COLOR_PALETTE,
  OrnamentKind,
  WishOrnament,
} from '../types';
import { t } from '../utils/i18n';

interface HangWishModalProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
  onSubmit: (payload: { author: string; wish: string; kind: OrnamentKind; color: string }) => void;
}

export const HangWishModal: React.FC<HangWishModalProps> = ({
  open,
  locale,
  onClose,
  onSubmit,
}) => {
  const copy = t(locale);
  const [author, setAuthor] = useState('');
  const [wish, setWish] = useState('');
  const [kind, setKind] = useState<OrnamentKind>('star');
  const [color, setColor] = useState(ORNAMENT_COLOR_PALETTE[1]);

  if (!open) return null;

  const kinds: Array<{ id: OrnamentKind; Icon: React.FC<{ className?: string }> }> = [
    { id: 'bauble', Icon: Circle },
    { id: 'star', Icon: Star },
    { id: 'heart', Icon: Heart },
    { id: 'bell', Icon: Bell },
  ];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wish.trim()) return;
    onSubmit({
      author: author.trim() || (locale === 'zh' ? '匿名旅人' : 'Anonymous'),
      wish: wish.trim().slice(0, 120),
      kind,
      color,
    });
    setAuthor('');
    setWish('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" onClick={onClose}>
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="glass-dark fade-in-up w-full max-w-sm rounded-3xl p-6 text-[#f6efe2] space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#f5cf7a]" />
            <h3 className="font-poetic text-lg font-medium">{copy.wishModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-white/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Kind selector */}
        <div className="grid grid-cols-4 gap-2">
          {kinds.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setKind(id)}
              className={`flex h-11 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                kind === id
                  ? 'border-[#f4ce7c] bg-[#f4ce7c]/20 text-[#ffe3a0]'
                  : 'border-white/15 bg-white/5 text-white/65'
              }`}
            >
              <Icon className="h-5 w-5" />
            </button>
          ))}
        </div>

        {/* Color palette */}
        <div className="flex items-center justify-between px-1">
          {ORNAMENT_COLOR_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setColor(hex)}
              className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                color === hex ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-[#101828]' : 'hover:scale-110'
              }`}
              style={{ background: hex }}
            />
          ))}
        </div>

        <input
          value={author}
          maxLength={20}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder={copy.wishAuthorPlaceholder}
          className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#f4ce7c]"
        />
        <textarea
          required
          rows={3}
          maxLength={100}
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          placeholder={copy.wishContentPlaceholder}
          className="w-full resize-none rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#f4ce7c]"
        />

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-white/15 py-2.5 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
          >
            {copy.cancel}
          </button>
          <button
            type="submit"
            className="flex-1 rounded-full bg-gradient-to-r from-[#d49d44] to-[#f4d482] py-2.5 text-xs font-semibold text-[#1a1106] hover:scale-[1.02] transition-transform cursor-pointer"
          >
            {copy.wishSubmit}
          </button>
        </div>
      </form>
    </div>
  );
};

interface WishPopupProps {
  ornament: WishOrnament | null;
  locale: Locale;
  onClose: () => void;
}

export const WishPopup: React.FC<WishPopupProps> = ({ ornament, locale, onClose }) => {
  if (!ornament) return null;
  const copy = t(locale);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-dark fade-in-up w-full max-w-xs rounded-3xl p-6 text-center space-y-3"
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full shadow-lg"
          style={{
            background: ornament.color,
            boxShadow: `0 0 24px ${ornament.color}`,
          }}
        >
          <Sparkles className="h-5 w-5 text-[#141414]" />
        </div>
        <p className="font-poetic text-base leading-relaxed text-[#fff5e2]">“{ornament.wish}”</p>
        <div className="text-xs text-[#f2cf7e]">
          {copy.ornamentFrom} · {ornament.author}
        </div>
        <button
          onClick={onClose}
          className="mt-2 rounded-full border border-white/15 px-5 py-1.5 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
        >
          {copy.close}
        </button>
      </div>
    </div>
  );
};

interface PolaroidLightboxProps {
  photo: MemoryPhoto | null;
  locale: Locale;
  onClose: () => void;
}

export const PolaroidLightbox: React.FC<PolaroidLightboxProps> = ({ photo, locale, onClose }) => {
  if (!photo) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="fade-in-up relative w-full max-w-md rounded-2xl bg-[#fbf6ec] p-4 pb-6 text-[#3a281d] shadow-[0_32px_90px_rgba(0,0,0,0.65)]"
      >
        <button
          onClick={onClose}
          className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#1a1f2d] text-white shadow-lg hover:scale-105 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        <img
          src={photo.src}
          alt={locale === 'zh' ? photo.titleZh : photo.titleEn}
          className="aspect-[4/3] w-full rounded-lg object-cover"
        />
        <div className="mt-4 px-2 text-center">
          <div className="font-poetic text-xl font-semibold text-[#573422]">
            {locale === 'zh' ? photo.titleZh : photo.titleEn}
          </div>
          <div className="mt-1 text-xs tracking-[0.22em] text-[#9b7b5b]">{photo.date}</div>
          <p className="mt-2.5 font-poetic text-sm leading-relaxed text-[#5c4333]">
            {locale === 'zh' ? photo.captionZh : photo.captionEn}
          </p>
        </div>
      </div>
    </div>
  );
};

interface ControlsInfoModalProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
}

export const ControlsInfoModal: React.FC<ControlsInfoModalProps> = ({ open, locale, onClose }) => {
  if (!open) return null;
  const copy = t(locale);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-dark fade-in-up w-full max-w-sm rounded-3xl p-6 text-[#f5ede0] space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-poetic text-lg font-medium text-[#ffe29e]">{copy.gestureDescTitle}</h3>
          <button onClick={onClose} className="text-white/65 hover:text-white cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="whitespace-pre-line text-xs sm:text-[13px] leading-[1.85] text-white/80">
          {copy.gestureDescBody}
        </p>
        <button
          onClick={onClose}
          className="mt-2 w-full rounded-full bg-white/12 py-2.5 text-xs font-medium hover:bg-white/20 cursor-pointer"
        >
          {copy.close}
        </button>
      </div>
    </div>
  );
};
