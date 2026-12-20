import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Monitor,
  Palette,
  RotateCcw,
  Smartphone,
  Sparkles,
  Type,
} from 'lucide-react';
import {
  Product,
  StoreFontFamily,
  StoreProfile,
  StoreTemplateId,
} from '../../types/tunza';
import { STORE_TEMPLATES } from '../../data/mockData';
import { getStoreDisplayPath, getStorePublicUrl } from '../../utils/storage';
import { deriveLogoText } from '../../utils/image';
import { StorefrontExperience } from '../storefront/StorefrontExperience';

interface StorefrontStudioViewProps {
  store: StoreProfile;
  products: Product[];
  onUpdateStore: (next: StoreProfile) => Promise<void> | void;
}

type StudioTab = 'style' | 'colors' | 'text';

interface ColorPreset {
  id: string;
  name: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
}

const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'pure',
    name: 'Pure',
    backgroundColor: '#FFFFFF',
    textColor: '#1D1D1F',
    accentColor: '#1D1D1F',
  },
  {
    id: 'alabaster',
    name: 'Alabaster',
    backgroundColor: '#F5F5F7',
    textColor: '#1D1D1F',
    accentColor: '#0071E3',
  },
  {
    id: 'paper',
    name: 'Warm Paper',
    backgroundColor: '#FAF8F5',
    textColor: '#1C1917',
    accentColor: '#92400E',
  },
  {
    id: 'botanical',
    name: 'Botanical',
    backgroundColor: '#F3F7F4',
    textColor: '#14261C',
    accentColor: '#166534',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    backgroundColor: '#0E0E11',
    textColor: '#F5F5F7',
    accentColor: '#FFFFFF',
  },
  {
    id: 'espresso',
    name: 'Espresso',
    backgroundColor: '#191513',
    textColor: '#F5EFEA',
    accentColor: '#D97706',
  },
];

const FONT_OPTIONS: { id: StoreFontFamily; label: string; sample: string; className: string }[] = [
  { id: 'sans', label: 'Clean Sans', sample: 'Aa', className: 'font-sans' },
  { id: 'serif', label: 'Editorial Serif', sample: 'Aa', className: 'font-serif' },
  { id: 'mono', label: 'Studio Mono', sample: 'Aa', className: 'font-mono' },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeHex(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  if (HEX_RE.test(cleaned)) return cleaned;
  return cleaned;
}

function getInitialHeadline(store: StoreProfile): string {
  const custom = store.seoTitle?.trim() || '';
  const defaultAuto = `${store.name} — ${store.businessCategory}`.trim();
  if (custom && custom.toLowerCase() !== defaultAuto.toLowerCase()) {
    return custom;
  }
  return '';
}

function renderTemplateGlyph(id: StoreTemplateId, active: boolean) {
  const bar = active ? 'bg-[#1D1D1F]' : 'bg-black/25';
  const soft = active ? 'bg-black/15' : 'bg-black/10';
  if (id === 'minimal') {
    return (
      <div className="w-full h-11 rounded-xl bg-[#F5F5F7] p-2 flex flex-col items-center justify-center gap-1">
        <div className={`w-8 h-1 rounded-full ${bar}`} />
        <div className={`w-12 h-0.5 rounded-full ${soft}`} />
        <div className="grid grid-cols-3 gap-1 w-full mt-0.5">
          <div className={`h-3.5 rounded ${soft}`} />
          <div className={`h-3.5 rounded ${soft}`} />
          <div className={`h-3.5 rounded ${soft}`} />
        </div>
      </div>
    );
  }
  if (id === 'modern') {
    return (
      <div className="w-full h-11 rounded-xl bg-[#F5F5F7] p-2 flex flex-col justify-between gap-1">
        <div className="grid grid-cols-2 gap-1 flex-1">
          <div className="flex flex-col justify-center gap-1">
            <div className={`w-7 h-1 rounded-full ${bar}`} />
            <div className={`w-5 h-0.5 rounded-full ${soft}`} />
          </div>
          <div className={`rounded ${bar} opacity-20`} />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <div className={`h-2 rounded ${soft}`} />
          <div className={`h-2 rounded ${soft}`} />
          <div className={`h-2 rounded ${soft}`} />
        </div>
      </div>
    );
  }
  if (id === 'boutique') {
    return (
      <div className="w-full h-11 rounded-xl bg-[#F5F5F7] p-2 flex flex-col justify-between gap-1">
        <div className={`w-full h-5 rounded ${bar} opacity-25 flex items-end p-1`}>
          <div className="w-7 h-1 rounded-full bg-white/90" />
        </div>
        <div className="grid grid-cols-2 gap-1">
          <div className={`h-2.5 rounded ${soft}`} />
          <div className={`h-2.5 rounded ${soft}`} />
        </div>
      </div>
    );
  }
  return (
    <div className="w-full h-11 rounded-xl bg-[#F5F5F7] p-2 flex flex-col justify-between gap-1">
      <div className={`w-full h-2 rounded-full ${soft}`} />
      <div className="grid grid-cols-4 gap-1 flex-1">
        <div className={`rounded ${bar} opacity-20`} />
        <div className={`rounded ${soft}`} />
        <div className={`rounded ${bar} opacity-20`} />
        <div className={`rounded ${soft}`} />
      </div>
    </div>
  );
}

export function StorefrontStudioView({
  store,
  products,
  onUpdateStore,
}: StorefrontStudioViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('style');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  // Draft design state
  const [template, setTemplate] = useState<StoreTemplateId>(store.template);
  const [fontFamily, setFontFamily] = useState<StoreFontFamily>(
    store.fontFamily || 'sans'
  );
  const [backgroundColor, setBackgroundColor] = useState(
    store.backgroundColor || '#FFFFFF'
  );
  const [textColor, setTextColor] = useState(store.textColor || '#1D1D1F');
  const [accentColor, setAccentColor] = useState(
    store.accentColor || '#1D1D1F'
  );
  const [storeName, setStoreName] = useState(store.name);
  const [heroHeadline, setHeroHeadline] = useState(() =>
    getInitialHeadline(store)
  );
  const [description, setDescription] = useState(store.description ?? '');
  const [operatingHours, setOperatingHours] = useState(
    store.operatingHours ?? ''
  );
  const [socialInstagram, setSocialInstagram] = useState(
    store.socialInstagram ?? ''
  );
  const [socialTiktok, setSocialTiktok] = useState(store.socialTiktok ?? '');
  const [socialFacebook, setSocialFacebook] = useState(
    store.socialFacebook ?? ''
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  // Keep draft aligned when store prop updates after external save
  useEffect(() => {
    setTemplate(store.template);
    setFontFamily(store.fontFamily || 'sans');
    setBackgroundColor(store.backgroundColor || '#FFFFFF');
    setTextColor(store.textColor || '#1D1D1F');
    setAccentColor(store.accentColor || '#1D1D1F');
    setStoreName(store.name);
    setHeroHeadline(getInitialHeadline(store));
    setDescription(store.description ?? '');
    setOperatingHours(store.operatingHours ?? '');
    setSocialInstagram(store.socialInstagram ?? '');
    setSocialTiktok(store.socialTiktok ?? '');
    setSocialFacebook(store.socialFacebook ?? '');
  }, [store]);

  const isDirty = useMemo(() => {
    return (
      template !== store.template ||
      fontFamily !== (store.fontFamily || 'sans') ||
      backgroundColor.toUpperCase() !==
        (store.backgroundColor || '#FFFFFF').toUpperCase() ||
      textColor.toUpperCase() !==
        (store.textColor || '#1D1D1F').toUpperCase() ||
      accentColor.toUpperCase() !==
        (store.accentColor || '#1D1D1F').toUpperCase() ||
      storeName !== store.name ||
      heroHeadline !== getInitialHeadline(store) ||
      description !== (store.description ?? '') ||
      operatingHours !== (store.operatingHours ?? '') ||
      socialInstagram !== (store.socialInstagram ?? '') ||
      socialTiktok !== (store.socialTiktok ?? '') ||
      socialFacebook !== (store.socialFacebook ?? '')
    );
  }, [
    accentColor,
    backgroundColor,
    description,
    fontFamily,
    heroHeadline,
    operatingHours,
    socialFacebook,
    socialInstagram,
    socialTiktok,
    store,
    storeName,
    template,
    textColor,
  ]);

  const previewStore = useMemo<StoreProfile>(() => {
    const cleanName = storeName.trim() || store.name || 'Your Store';
    const safeBg = HEX_RE.test(backgroundColor)
      ? backgroundColor
      : store.backgroundColor || '#FFFFFF';
    const safeText = HEX_RE.test(textColor)
      ? textColor
      : store.textColor || '#1D1D1F';
    const safeAccent = HEX_RE.test(accentColor)
      ? accentColor
      : store.accentColor || '#1D1D1F';

    return {
      ...store,
      name: cleanName,
      logoText: deriveLogoText(cleanName),
      template,
      fontFamily,
      backgroundColor: safeBg,
      textColor: safeText,
      accentColor: safeAccent,
      seoTitle:
        heroHeadline.trim() || `${cleanName} — ${store.businessCategory}`,
      description,
      operatingHours,
      socialInstagram,
      socialTiktok,
      socialFacebook,
    };
  }, [
    accentColor,
    backgroundColor,
    description,
    fontFamily,
    heroHeadline,
    operatingHours,
    socialFacebook,
    socialInstagram,
    socialTiktok,
    store,
    storeName,
    template,
    textColor,
  ]);

  const publicUrl = useMemo(() => getStorePublicUrl(store.handle), [store.handle]);
  const displayUrl = useMemo(
    () => getStoreDisplayPath(store.handle),
    [store.handle]
  );

  const handleResetDraft = () => {
    setTemplate(store.template);
    setFontFamily(store.fontFamily || 'sans');
    setBackgroundColor(store.backgroundColor || '#FFFFFF');
    setTextColor(store.textColor || '#1D1D1F');
    setAccentColor(store.accentColor || '#1D1D1F');
    setStoreName(store.name);
    setHeroHeadline(getInitialHeadline(store));
    setDescription(store.description ?? '');
    setOperatingHours(store.operatingHours ?? '');
    setSocialInstagram(store.socialInstagram ?? '');
    setSocialTiktok(store.socialTiktok ?? '');
    setSocialFacebook(store.socialFacebook ?? '');
    setError('');
  };

  const handleSave = async () => {
    setError('');
    const cleanName = storeName.trim();
    if (!cleanName) {
      setError('Store name cannot be empty.');
      setActiveTab('text');
      return;
    }
    if (!HEX_RE.test(backgroundColor) || !HEX_RE.test(textColor) || !HEX_RE.test(accentColor)) {
      setError('Enter valid 6-digit hex colors (for example #1D1D1F).');
      setActiveTab('colors');
      return;
    }

    setSaving(true);
    try {
      await onUpdateStore({
        ...store,
        name: cleanName,
        logoText: deriveLogoText(cleanName),
        template,
        fontFamily,
        backgroundColor: backgroundColor.toUpperCase(),
        textColor: textColor.toUpperCase(),
        accentColor: accentColor.toUpperCase(),
        seoTitle:
          heroHeadline.trim() || `${cleanName} — ${store.businessCategory}`,
        description: description.trim(),
        operatingHours: operatingHours.trim(),
        socialInstagram: socialInstagram.trim(),
        socialTiktok: socialTiktok.trim(),
        socialFacebook: socialFacebook.trim(),
      });
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      setSavedNotice(true);
      savedTimerRef.current = window.setTimeout(() => {
        setSavedNotice(false);
        savedTimerRef.current = null;
      }, 3000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save your storefront design. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activePresetId = useMemo(() => {
    const match = COLOR_PRESETS.find(
      (p) =>
        p.backgroundColor.toUpperCase() === backgroundColor.toUpperCase() &&
        p.textColor.toUpperCase() === textColor.toUpperCase() &&
        p.accentColor.toUpperCase() === accentColor.toUpperCase()
    );
    return match?.id ?? null;
  }, [accentColor, backgroundColor, textColor]);

  const inputClass =
    'w-full min-h-[42px] px-3.5 py-2 text-[13px] text-[#1D1D1F] bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-black/15 focus:ring-4 focus:ring-black/[0.04] rounded-2xl placeholder:text-[#86868B] transition-all focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-tight">
            Storefront
          </h1>
          <p className="mt-1 text-[14px] text-[#6E6E73]">
            Customize your template, colors, typography, and copy with live preview.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <AnimatePresence>
            {savedNotice && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-[12px] font-medium text-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Saved</span>
              </motion.span>
            )}
          </AnimatePresence>

          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-[13px] font-medium bg-white border border-black/[0.08] text-[#1D1D1F] rounded-full hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 stroke-[1.8]" />
            <span>Open live</span>
          </a>
        </div>
      </div>

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Control Panel */}
        <section className="xl:col-span-4 bg-white border border-black/[0.06] rounded-3xl shadow-[0_1px_2px_rgba(0,0,0,0.025),0_8px_24px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col">
          {/* Segmented Control */}
          <div className="p-4 border-b border-black/[0.06]">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F5F5F7]">
              {(
                [
                  { id: 'style', label: 'Style', icon: Sparkles },
                  { id: 'colors', label: 'Colors', icon: Palette },
                  { id: 'text', label: 'Text', icon: Type },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[34px] px-2.5 py-1.5 rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="studio-tab-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                        className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5 stroke-[1.8]" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls Body */}
          <div className="p-5 space-y-5 max-h-[640px] overflow-y-auto">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-2xl bg-red-50 border border-red-200/70 text-[12px] text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <AnimatePresence mode="wait">
              {activeTab === 'style' && (
                <motion.div
                  key="tab-style"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-6"
                >
                  {/* Templates */}
                  <div className="space-y-3">
                    <h2 className="text-[13px] font-semibold text-[#1D1D1F]">
                      Template
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {STORE_TEMPLATES.map((item) => {
                        const active = template === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setTemplate(item.id)}
                            className={`text-left p-2.5 rounded-2xl border transition-all cursor-pointer ${
                              active
                                ? 'border-[#1D1D1F] bg-[#F5F5F7]/60 ring-2 ring-black/[0.06]'
                                : 'border-black/[0.07] hover:border-black/20 bg-white'
                            }`}
                          >
                            {renderTemplateGlyph(item.id, active)}
                            <div className="mt-2 flex items-center justify-between gap-1">
                              <span className="text-[12px] font-semibold text-[#1D1D1F] truncate">
                                {item.id === 'modern' ? 'Modern' : item.name}
                              </span>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-[#1D1D1F] shrink-0 stroke-[2.5]" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Typography */}
                  <div className="space-y-3 pt-1 border-t border-black/[0.06]">
                    <h2 className="text-[13px] font-semibold text-[#1D1D1F] pt-3">
                      Typography
                    </h2>
                    <div className="grid grid-cols-3 gap-2">
                      {FONT_OPTIONS.map((font) => {
                        const active = fontFamily === font.id;
                        return (
                          <button
                            key={font.id}
                            type="button"
                            onClick={() => setFontFamily(font.id)}
                            className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                              active
                                ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                                : 'border-black/[0.07] bg-white text-[#1D1D1F] hover:border-black/20'
                            }`}
                          >
                            <span
                              className={`block text-[20px] font-semibold leading-none ${font.className}`}
                            >
                              {font.sample}
                            </span>
                            <span
                              className={`block mt-1.5 text-[11px] font-medium ${
                                active ? 'text-white/85' : 'text-[#6E6E73]'
                              }`}
                            >
                              {font.id === 'sans'
                                ? 'Sans'
                                : font.id === 'serif'
                                  ? 'Serif'
                                  : 'Mono'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'colors' && (
                <motion.div
                  key="tab-colors"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-6"
                >
                  {/* One-tap Theme Presets */}
                  <div className="space-y-3">
                    <h2 className="text-[13px] font-semibold text-[#1D1D1F]">
                      Theme presets
                    </h2>
                    <div className="grid grid-cols-2 gap-2">
                      {COLOR_PRESETS.map((preset) => {
                        const active = activePresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setBackgroundColor(preset.backgroundColor);
                              setTextColor(preset.textColor);
                              setAccentColor(preset.accentColor);
                            }}
                            className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#1D1D1F] bg-[#F5F5F7]/60 ring-2 ring-black/[0.06]'
                                : 'border-black/[0.07] bg-white hover:border-black/20'
                            }`}
                          >
                            <span
                              style={{ backgroundColor: preset.backgroundColor }}
                              className="w-7 h-7 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                            >
                              <span
                                style={{ backgroundColor: preset.accentColor }}
                                className="w-3 h-3 rounded-full"
                              />
                            </span>
                            <span className="text-[12px] font-medium text-[#1D1D1F] truncate">
                              {preset.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Hex Pickers */}
                  <div className="space-y-3 pt-4 border-t border-black/[0.06]">
                    <h2 className="text-[13px] font-semibold text-[#1D1D1F]">
                      Custom palette
                    </h2>
                    {(
                      [
                        {
                          label: 'Background',
                          value: backgroundColor,
                          onChange: setBackgroundColor,
                        },
                        {
                          label: 'Text',
                          value: textColor,
                          onChange: setTextColor,
                        },
                        {
                          label: 'Accent & buttons',
                          value: accentColor,
                          onChange: setAccentColor,
                        },
                      ] as const
                    ).map((field) => (
                      <div
                        key={field.label}
                        className="flex items-center justify-between gap-3 py-1"
                      >
                        <span className="text-[13px] text-[#6E6E73]">
                          {field.label}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="relative w-8 h-8 rounded-full border border-black/15 overflow-hidden cursor-pointer shrink-0">
                            <input
                              type="color"
                              value={HEX_RE.test(field.value) ? field.value : '#1D1D1F'}
                              onChange={(e) =>
                                field.onChange(e.target.value.toUpperCase())
                              }
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                            <span
                              style={{
                                backgroundColor: HEX_RE.test(field.value)
                                  ? field.value
                                  : '#1D1D1F',
                              }}
                              className="block w-full h-full"
                            />
                          </label>
                          <input
                            type="text"
                            maxLength={7}
                            value={field.value}
                            onChange={(e) =>
                              field.onChange(normalizeHex(e.target.value))
                            }
                            aria-label={`${field.label} hex color`}
                            className="w-[88px] h-8 px-2.5 text-[12px] font-mono text-[#1D1D1F] bg-[#F5F5F7] rounded-xl focus:outline-none focus:bg-white focus:border focus:border-black/15 tabular-nums uppercase"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {activeTab === 'text' && (
                <motion.div
                  key="tab-text"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="studio-store-name"
                      className="block text-[12px] font-medium text-[#6E6E73] mb-1.5"
                    >
                      Store name
                    </label>
                    <input
                      id="studio-store-name"
                      type="text"
                      maxLength={120}
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder="Your brand or name"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="studio-hero-headline"
                      className="block text-[12px] font-medium text-[#6E6E73] mb-1.5"
                    >
                      Hero headline
                    </label>
                    <input
                      id="studio-hero-headline"
                      type="text"
                      maxLength={160}
                      value={heroHeadline}
                      onChange={(e) => setHeroHeadline(e.target.value)}
                      placeholder={storeName || 'Defaults to your store name'}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="studio-description"
                        className="block text-[12px] font-medium text-[#6E6E73]"
                      >
                        Intro & tagline
                      </label>
                      <span className="text-[11px] text-[#86868B] tabular-nums">
                        {description.length}/600
                      </span>
                    </div>
                    <textarea
                      id="studio-description"
                      rows={3}
                      maxLength={600}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Tell visitors what you create, offer, or sell..."
                      className={`${inputClass} resize-y`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="studio-hours"
                      className="block text-[12px] font-medium text-[#6E6E73] mb-1.5"
                    >
                      Hours or availability note
                    </label>
                    <input
                      id="studio-hours"
                      type="text"
                      maxLength={120}
                      value={operatingHours}
                      onChange={(e) => setOperatingHours(e.target.value)}
                      placeholder="e.g. Mon–Sat, 9am–6pm"
                      className={inputClass}
                    />
                  </div>

                  <div className="pt-3 border-t border-black/[0.06] space-y-3">
                    <p className="text-[12px] font-semibold text-[#1D1D1F]">
                      Social links
                    </p>
                    <input
                      type="text"
                      maxLength={200}
                      value={socialInstagram}
                      onChange={(e) => setSocialInstagram(e.target.value)}
                      placeholder="Instagram (@handle or URL)"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      maxLength={200}
                      value={socialTiktok}
                      onChange={(e) => setSocialTiktok(e.target.value)}
                      placeholder="TikTok (@handle or URL)"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      maxLength={200}
                      value={socialFacebook}
                      onChange={(e) => setSocialFacebook(e.target.value)}
                      placeholder="Facebook page URL"
                      className={inputClass}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Save / Reset Bar */}
          <div className="p-4 border-t border-black/[0.06] bg-[#FAFAFC] flex items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={handleResetDraft}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium text-[#6E6E73] rounded-full hover:bg-black/[0.05] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              disabled={!isDirty || saving}
              onClick={handleSave}
              className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-2 px-5 py-2 text-[13px] font-medium bg-[#1D1D1F] text-white rounded-full hover:bg-[#333336] active:scale-[0.99] transition-all disabled:opacity-40 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {saving
                  ? 'Saving...'
                  : isDirty
                    ? 'Save changes'
                    : 'Up to date'}
              </span>
            </button>
          </div>
        </section>

        {/* Right Live Preview Stage */}
        <section className="xl:col-span-8 space-y-3">
          {/* Preview Chrome Bar */}
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
              {(
                [
                  { id: 'desktop', label: 'Desktop', icon: Monitor },
                  { id: 'mobile', label: 'Mobile', icon: Smartphone },
                ] as const
              ).map((vp) => {
                const Icon = vp.icon;
                const active = viewport === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => setViewport(vp.id)}
                    className={`relative min-h-[32px] px-3 py-1 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="studio-viewport-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                        className="absolute inset-0 rounded-full bg-[#F2F2F7]"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5 stroke-[1.8]" />
                    <span className="relative z-10">{vp.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline text-[12px] text-[#86868B] truncate max-w-[260px]">
              {displayUrl}
            </span>
          </div>

          {/* Preview Frame */}
          <div className="bg-[#ECECEF] border border-black/[0.06] rounded-[28px] p-3 sm:p-5 flex justify-center overflow-hidden">
            <motion.div
              layout
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              className={`bg-white border border-black/[0.08] rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.1)] overflow-hidden flex flex-col ${
                viewport === 'mobile' ? 'w-full max-w-[390px]' : 'w-full'
              }`}
            >
              {/* Subtle Browser Titlebar */}
              <div className="h-9 px-3.5 bg-[#FAFAFC] border-b border-black/[0.06] flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-black/15" />
                  <span className="w-2.5 h-2.5 rounded-full bg-black/15" />
                  <span className="w-2.5 h-2.5 rounded-full bg-black/15" />
                </div>
                <div className="mx-auto px-3 py-0.5 rounded-full bg-white border border-black/[0.05] text-[11px] text-[#86868B] truncate max-w-[65%]">
                  {displayUrl}
                </div>
                <div className="w-9 shrink-0" />
              </div>

              {/* Scrollable Live Storefront Canvas */}
              <div className="max-h-[680px] overflow-y-auto overflow-x-hidden">
                <StorefrontExperience
                  store={previewStore}
                  products={products}
                  activeTemplate={template}
                  previewMode
                />
              </div>
            </motion.div>
          </div>
        </section>
      </div>
    </div>
  );
}
