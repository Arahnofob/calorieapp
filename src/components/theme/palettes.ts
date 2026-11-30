export type PaletteId = 'sky' | 'citrus' | 'fresh' | 'berry' | 'lagoon' | 'graphite';

export interface PaletteOption {
  id: PaletteId;
  name: string;
  description: string;
  /** Swatches shown in the picker: [background, card, primary, accent] for light then dark. */
  light: [string, string, string, string];
  dark: [string, string, string, string];
}

export const DEFAULT_PALETTE: PaletteId = 'sky';
export const PALETTE_STORAGE_KEY = 'calorie-palette';

export const PALETTES: PaletteOption[] = [
  {
    id: 'sky',
    name: 'Sky',
    description: 'Clean white cards on a soft blue sky',
    light: ['#f1f4f9', '#ffffff', '#1f6feb', '#e5484d'],
    dark: ['#0d1320', '#161e2e', '#4d8dff', '#ff6b70'],
  },
  {
    id: 'citrus',
    name: 'Citrus',
    description: 'Tangerine and peach, warm and lively',
    light: ['#fff6ee', '#ffffff', '#f26a2e', '#d63e6a'],
    dark: ['#1f1611', '#2e2119', '#ff8a4c', '#ff6f91'],
  },
  {
    id: 'fresh',
    name: 'Fresh',
    description: 'Basil green on cream, like a farmers market',
    light: ['#f4f3ea', '#ffffff', '#2e7d57', '#d9534f'],
    dark: ['#131b16', '#1d2922', '#6fd39b', '#ff8a73'],
  },
  {
    id: 'berry',
    name: 'Berry',
    description: 'Raspberry and blush with a plum night mode',
    light: ['#fbf2f5', '#ffffff', '#c2316b', '#e0643c'],
    dark: ['#1c1219', '#2a1b26', '#ff6fa3', '#ff9566'],
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    description: 'Teal water with a coral accent',
    light: ['#eef7f6', '#ffffff', '#0e9384', '#f0644b'],
    dark: ['#0f1c1e', '#16282b', '#3dd6c3', '#ff8a73'],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    description: 'The original cool slate look',
    light: ['#f2f4f8', '#ffffff', '#1e2229', '#4f6fe6'],
    dark: ['#1e2229', '#20252e', '#f4f6fa', '#6c8eff'],
  },
];

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === 'string' && PALETTES.some((p) => p.id === value);
}

/** Class added to <html> for a palette (Graphite uses the base tokens, so none). */
export function paletteClass(id: PaletteId): string | null {
  return id === 'graphite' ? null : `palette-${id}`;
}

/**
 * Inline script run before first paint so a saved palette/theme applies without
 * a flash of the default colours.
 */
export const PALETTE_BOOT_SCRIPT = `(function(){try{var r=document.documentElement;var p=localStorage.getItem('${PALETTE_STORAGE_KEY}');var ids=${JSON.stringify(
  PALETTES.map((p) => p.id)
)};if(ids.indexOf(p)<0)p='${DEFAULT_PALETTE}';r.className=r.className.replace(/\\bpalette-[a-z]+\\b/g,'').trim();if(p!=='graphite')r.classList.add('palette-'+p);var t=localStorage.getItem('opencalory-theme')||'system';if(t==='system')t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t==='dark'||t==='light'){r.classList.remove('dark','light');r.classList.add(t);}}catch(e){}})();`;
