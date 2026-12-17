import React, { useCallback, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  Save,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { DailyLog, SvgLayerCard, WorkoutExercise } from '../types/fitness';

interface SvgLayersViewProps {
  dailyLog: DailyLog;
  dayExercises: WorkoutExercise[];
  calorieGoal: number;
  stepGoal: number;
  savedCards: SvgLayerCard[];
  onSaveCard: (input: {
    id?: string;
    title: string;
    prompt: string;
    svgContent: string;
  }) => Promise<SvgLayerCard | null>;
  onDeleteCard: (id: string) => Promise<void>;
}

interface ParsedLayer {
  index: number;
  id: string;
  visible: boolean;
  primaryColor: string;
}

interface ParsedTextNode {
  index: number;
  content: string;
  fill: string;
}

function sanitizeSvg(raw: string): string {
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true },
    ADD_ATTR: ['viewBox', 'preserveAspectRatio', 'data-layer-name'],
  });
}

function normalizeColorToHex(color: string | null): string {
  if (!color) return '#111113';
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return '#111113';
}

function buildDailyWorkoutSvg(
  dailyLog: DailyLog,
  exercises: WorkoutExercise[],
  calorieGoal: number,
  stepGoal: number
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const totalSets = exercises.reduce((acc, e) => acc + e.sets, 0);
  const doneSets = exercises.reduce((acc, e) => acc + e.completedSets, 0);
  const stepPct = Math.min(1, stepGoal > 0 ? dailyLog.steps / stepGoal : 0);
  const calPct = Math.min(1, calorieGoal > 0 ? dailyLog.calories / calorieGoal : 0);
  const circ = 2 * Math.PI * 52;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800">
  <g id="tlo-karty" data-layer-name="Tło karty">
    <rect x="0" y="0" width="600" height="800" rx="48" fill="#111113" />
    <rect x="24" y="24" width="552" height="752" rx="36" fill="#1C1C1E" stroke="#2C2C2E" stroke-width="2" />
  </g>
  <g id="naglowek" data-layer-name="Nagłówek i data">
    <text x="64" y="102" fill="#A1A1AA" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="500">${esc(dailyLog.dateKey)} · KINETIK</text>
    <text x="64" y="154" fill="#F5F5F7" font-family="Plus Jakarta Sans, sans-serif" font-size="38" font-weight="700">${esc(dailyLog.planTitle || 'Plan treningowy')}</text>
  </g>
  <g id="piercienie-postepu" data-layer-name="Pierścienie aktywności">
    <rect x="64" y="210" width="224" height="240" rx="28" fill="#242426" />
    <circle cx="176" cy="300" r="52" fill="none" stroke="#10B981" stroke-opacity="0.2" stroke-width="12" />
    <circle cx="176" cy="300" r="52" fill="none" stroke="#10B981" stroke-width="12" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - stepPct)).toFixed(1)}" transform="rotate(-90 176 300)" />
    <text x="176" y="394" text-anchor="middle" fill="#F5F5F7" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700">${dailyLog.steps.toLocaleString('pl-PL')}</text>
    <text x="176" y="422" text-anchor="middle" fill="#10B981" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">KROKI</text>

    <rect x="312" y="210" width="224" height="240" rx="28" fill="#242426" />
    <circle cx="424" cy="300" r="52" fill="none" stroke="#FF2D55" stroke-opacity="0.2" stroke-width="12" />
    <circle cx="424" cy="300" r="52" fill="none" stroke="#FF2D55" stroke-width="12" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ * (1 - calPct)).toFixed(1)}" transform="rotate(-90 424 300)" />
    <text x="424" y="394" text-anchor="middle" fill="#F5F5F7" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700">${dailyLog.calories.toLocaleString('pl-PL')} kcal</text>
    <text x="424" y="422" text-anchor="middle" fill="#FF2D55" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="600">SPALONE KALORIE</text>
  </g>
  <g id="podsumowanie-treningu" data-layer-name="Podsumowanie serii">
    <rect x="64" y="486" width="472" height="196" rx="28" fill="#242426" />
    <text x="96" y="540" fill="#A1A1AA" font-family="Plus Jakarta Sans, sans-serif" font-size="18" font-weight="500">UKOŃCZONE SERIE</text>
    <text x="96" y="602" fill="#F5F5F7" font-family="JetBrains Mono, monospace" font-size="52" font-weight="700">${doneSets} / ${totalSets}</text>
    <text x="96" y="648" fill="#A1A1AA" font-family="Plus Jakarta Sans, sans-serif" font-size="18" font-weight="500">${exercises.length} ćwiczeń w planie dnia</text>
  </g>
  <g id="stopka-marki" data-layer-name="Stopka">
    <text x="64" y="736" fill="#71717A" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="500">Kinetik · Minimalist Fitness Studio</text>
  </g>
</svg>`;
}

export const SvgLayersView: React.FC<SvgLayersViewProps> = ({
  dailyLog,
  dayExercises,
  calorieGoal,
  stepGoal,
  savedCards,
  onSaveCard,
  onDeleteCard,
}) => {
  const [prompt, setPrompt] = useState(
    'Minimalistyczny plakat treningowy iOS z pierścieniem postępu i napisem TRENING SIŁOWY'
  );
  const [aspectRatio, setAspectRatio] = useState<'3:4' | '1:1' | '9:16' | '16:9'>('3:4');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | undefined>(undefined);
  const [cardTitle, setCardTitle] = useState('Podsumowanie treningu');
  const [inspectorTab, setInspectorTab] = useState<'layers' | 'text' | 'colors'>('layers');
  const [saving, setSaving] = useState(false);

  const [svgMarkup, setSvgMarkup] = useState<string>(() =>
    sanitizeSvg(buildDailyWorkoutSvg(dailyLog, dayExercises, calorieGoal, stepGoal))
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Parse sanitized SVG DOM to extract <g> layers and <text> nodes
  const { layers, textNodes } = useMemo(() => {
    if (typeof window === 'undefined' || !svgMarkup) {
      return { layers: [] as ParsedLayer[], textNodes: [] as ParsedTextNode[] };
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return { layers: [], textNodes: [] };

    const gElements = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g'
    );
    const parsedLayers: ParsedLayer[] = gElements.map((g, idx) => {
      const display = g.getAttribute('display');
      const style = g.getAttribute('style') || '';
      const hidden = display === 'none' || /display\s*:\s*none/i.test(style);
      const firstColored = g.querySelector('[fill]:not([fill="none"]), [stroke]:not([stroke="none"])');
      const rawColor =
        firstColored?.getAttribute('fill') && firstColored.getAttribute('fill') !== 'none'
          ? firstColored.getAttribute('fill')
          : firstColored?.getAttribute('stroke') || '#111113';
      return {
        index: idx,
        id:
          g.getAttribute('data-layer-name') ||
          g.getAttribute('id') ||
          `Warstwa ${idx + 1}`,
        visible: !hidden,
        primaryColor: normalizeColorToHex(rawColor),
      };
    });

    const tElements = Array.from(svgEl.querySelectorAll('text'));
    const parsedTexts: ParsedTextNode[] = tElements.map((t, idx) => ({
      index: idx,
      content: t.textContent || '',
      fill: normalizeColorToHex(t.getAttribute('fill')),
    }));

    return { layers: parsedLayers, textNodes: parsedTexts };
  }, [svgMarkup]);

  const mutateSvg = useCallback(
    (mutator: (svgEl: SVGSVGElement) => void) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return;
      mutator(svgEl);
      const serialized = new XMLSerializer().serializeToString(svgEl);
      setSvgMarkup(sanitizeSvg(serialized));
    },
    [svgMarkup]
  );

  const toggleLayerVisibility = (layerIdx: number) => {
    mutateSvg((svgEl) => {
      const gElements = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = gElements[layerIdx];
      if (!target) return;
      const isHidden = target.getAttribute('display') === 'none';
      if (isHidden) {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const moveLayer = (layerIdx: number, direction: -1 | 1) => {
    mutateSvg((svgEl) => {
      const gElements = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const targetIdx = layerIdx + direction;
      if (targetIdx < 0 || targetIdx >= gElements.length) return;
      const current = gElements[layerIdx];
      const sibling = gElements[targetIdx];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const recolorLayer = (layerIdx: number, hexColor: string) => {
    mutateSvg((svgEl) => {
      const gElements = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = gElements[layerIdx];
      if (!target) return;
      const nodes = target.querySelectorAll('path, rect, circle, ellipse, polygon, line, text');
      let updated = false;
      nodes.forEach((node) => {
        const fill = node.getAttribute('fill');
        const stroke = node.getAttribute('stroke');
        if (fill && fill !== 'none') {
          node.setAttribute('fill', hexColor);
          updated = true;
        } else if (stroke && stroke !== 'none') {
          node.setAttribute('stroke', hexColor);
          updated = true;
        }
      });
      if (!updated) {
        target.setAttribute('fill', hexColor);
      }
    });
  };

  const updateTextContent = (textIdx: number, value: string) => {
    mutateSvg((svgEl) => {
      const texts = Array.from(svgEl.querySelectorAll('text'));
      const node = texts[textIdx];
      if (node) {
        node.textContent = value;
      }
    });
  };

  const updateTextColor = (textIdx: number, hexColor: string) => {
    mutateSvg((svgEl) => {
      const texts = Array.from(svgEl.querySelectorAll('text'));
      const node = texts[textIdx];
      if (node) {
        node.setAttribute('fill', hexColor);
      }
    });
  };

  const handleGenerateNanoBanana = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/svg-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleaned, aspectRatio }),
      });
      const data = (await response.json()) as { svg?: string; error?: string };
      if (!response.ok || !data.svg) {
        setErrorMsg(data.error || 'Nie udało się wygenerować warstwowej grafiki SVG.');
        return;
      }
      const cleanSvg = sanitizeSvg(data.svg);
      setSvgMarkup(cleanSvg);
      setActiveCardId(undefined);
      setCardTitle(cleaned.slice(0, 60));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Błąd połączenia z serwerem generowania SVG.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleBuildFromToday = () => {
    setErrorMsg(null);
    setActiveCardId(undefined);
    setCardTitle(dailyLog.planTitle || 'Podsumowanie dnia');
    setSvgMarkup(sanitizeSvg(buildDailyWorkoutSvg(dailyLog, dayExercises, calorieGoal, stepGoal)));
  };

  const handleImportSvgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const cleaned = sanitizeSvg(text);
      if (!cleaned.includes('<svg')) {
        setErrorMsg('Wybrany plik nie zawiera poprawnej grafiki SVG.');
        return;
      }
      setErrorMsg(null);
      setSvgMarkup(cleaned);
      setActiveCardId(undefined);
      setCardTitle(file.name.replace(/\.svg$/i, '').slice(0, 80));
    } catch {
      setErrorMsg('Nie udało się odczytać pliku SVG.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cardTitle.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'kinetik-card'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToCloud = async () => {
    setSaving(true);
    try {
      const saved = await onSaveCard({
        id: activeCardId,
        title: cardTitle,
        prompt,
        svgContent: svgMarkup,
      });
      if (saved) {
        setActiveCardId(saved.id);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Edytowalne warstwy SVG
          </p>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
            Studio Warstw
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBuildFromToday}
            className="min-h-[40px] px-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#111113] dark:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
          >
            Karta z dzisiaj
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3.5 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#111113] dark:text-white flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Importuj SVG
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            onChange={(e) => void handleImportSvgFile(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Nano Banana 3 Generation Form */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3.5">
        <form onSubmit={(e) => void handleGenerateNanoBanana(e)} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#111113] dark:text-white">
              Generuj warstwową grafikę (Nano Banana 3)
            </label>
            <div className="flex items-center gap-1">
              {(['3:4', '1:1', '9:16', '16:9'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono-num font-medium transition-colors cursor-pointer ${
                    aspectRatio === ratio
                      ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                      : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={600}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Opisz kartę treningową, infografikę lub ikonę warstwową..."
              className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-sm text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
            />
            <button
              type="submit"
              disabled={generating}
              className="min-h-[46px] px-5 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Generowanie...' : 'Generuj SVG'}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="rounded-2xl bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Canvas + Interactive Layer / Text / Color Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Live Sanitized SVG Preview */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={cardTitle}
              maxLength={100}
              onChange={(e) => setCardTitle(e.target.value)}
              aria-label="Nazwa karty SVG"
              className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#111113] dark:text-white outline-none"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveToCloud()}
                className="min-h-[40px] px-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-semibold text-[#111113] dark:text-white flex items-center gap-1.5 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Zapis...' : 'Zapisz'}
              </button>
              <button
                type="button"
                onClick={handleExportSvg}
                className="min-h-[40px] px-3 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Eksportuj .svg
              </button>
            </div>
          </div>

          <div
            className="w-full rounded-2xl bg-[#F5F5F7] dark:bg-[#0D0D0F] p-4 flex items-center justify-center overflow-hidden [&>svg]:max-h-[440px] [&>svg]:w-auto [&>svg]:max-w-full [&>svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        </section>

        {/* Inspector Panel */}
        <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
            <button
              type="button"
              onClick={() => setInspectorTab('layers')}
              className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                inspectorTab === 'layers'
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#111113] dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Warstwy
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('text')}
              className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                inspectorTab === 'text'
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#111113] dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <TypeIcon className="w-3.5 h-3.5" />
              Tekst
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('colors')}
              className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                inspectorTab === 'colors'
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#111113] dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Kolory
            </button>
          </div>

          {/* Tab 1: Toggle & Reorder <g> Layers */}
          {inspectorTab === 'layers' && (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {layers.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  Brak nazwanych grup &lt;g&gt; w tym SVG.
                </p>
              ) : (
                layers.map((layer, idx) => (
                  <div
                    key={`${layer.id}_${idx}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility(idx)}
                      aria-label={layer.visible ? `Ukryj ${layer.id}` : `Pokaż ${layer.id}`}
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-[#111113] dark:text-white shrink-0 cursor-pointer"
                    >
                      {layer.visible ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-zinc-400" />
                      )}
                    </button>

                    <span
                      className={`flex-1 min-w-0 text-xs font-semibold truncate ${
                        layer.visible
                          ? 'text-[#111113] dark:text-white'
                          : 'text-zinc-400 line-through'
                      }`}
                    >
                      {layer.id}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveLayer(idx, -1)}
                        aria-label="Przesuń warstwę niżej"
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === layers.length - 1}
                        onClick={() => moveLayer(idx, 1)}
                        aria-label="Przesuń warstwę wyżej"
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-[#1C1C1E] flex items-center justify-center text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 2: Live Edit <text> Copy */}
          {inspectorTab === 'text' && (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {textNodes.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  Brak edytowalnych węzłów &lt;text&gt; w tym SVG.
                </p>
              ) : (
                textNodes.map((node) => (
                  <div key={node.index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={node.content}
                      onChange={(e) => updateTextContent(node.index, e.target.value)}
                      className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-medium text-[#111113] dark:text-white outline-none focus:ring-2 focus:ring-[#111113]/20 dark:focus:ring-white/25"
                    />
                    <input
                      type="color"
                      value={node.fill}
                      onChange={(e) => updateTextColor(node.index, e.target.value)}
                      aria-label="Kolor tekstu"
                      className="w-10 h-10 rounded-xl border-0 bg-transparent cursor-pointer shrink-0"
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Restyle Layer Colors */}
          {inspectorTab === 'colors' && (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {layers.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  Brak warstw do zmiany kolorów.
                </p>
              ) : (
                layers.map((layer, idx) => (
                  <div
                    key={`${layer.id}_color_${idx}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E]"
                  >
                    <span className="text-xs font-semibold text-[#111113] dark:text-white truncate">
                      {layer.id}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-[11px] text-zinc-500 dark:text-zinc-400">
                        {layer.primaryColor}
                      </span>
                      <input
                        type="color"
                        value={layer.primaryColor}
                        onChange={(e) => recolorLayer(idx, e.target.value)}
                        aria-label={`Kolor warstwy ${layer.id}`}
                        className="w-9 h-9 rounded-xl border-0 bg-transparent cursor-pointer"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </div>

      {/* Saved Cloud Cards */}
      {savedCards.length > 0 && (
        <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111113] dark:text-white">
            Zapisane karty ({savedCards.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedCards.map((card) => (
              <div
                key={card.id}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSvgMarkup(sanitizeSvg(card.svgContent));
                    setCardTitle(card.title);
                    setPrompt(card.prompt);
                    setActiveCardId(card.id);
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#111113] dark:text-white truncate">
                    {card.title}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {card.prompt || 'Karta SVG'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteCard(card.id)}
                  aria-label={`Usuń ${card.title}`}
                  className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
