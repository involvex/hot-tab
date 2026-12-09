import { isChromeExtension } from "./platform";

export type ThemeMode = "light" | "dark" | "system";
export type ThemePreset = "default" | "hacker" | "paper" | "midnight";
export type BackgroundType = "gradient" | "solid" | "image";
export type WidgetSize = "s" | "m" | "l";
export type WidgetType = "search" | "clock" | "speedDial" | "notes" | "bookmarks" | "topSites";

export const EXTENSION_ONLY_WIDGET_TYPES: readonly WidgetType[] = ["bookmarks", "topSites"];

export function isExtensionOnlyWidget(type: WidgetType): boolean {
  return EXTENSION_ONLY_WIDGET_TYPES.includes(type);
}

const VALID_WIDGET_TYPES: readonly WidgetType[] = [
  "search",
  "clock",
  "speedDial",
  "notes",
  "bookmarks",
  "topSites",
];

function isWidgetType(value: unknown): value is WidgetType {
  return typeof value === "string" && (VALID_WIDGET_TYPES as readonly string[]).includes(value);
}

export type SearchProviderId = "browser" | "duckduckgo" | "brave" | "ecosia" | "custom";

export type SpeedDialLink = {
  id: string;
  title: string;
  url: string;
};

export type WidgetConfig = {
  id: string;
  type: WidgetType;
  size: WidgetSize;
  visible: boolean;
  order: number;
};

export type HotTabSettings = {
  version: 1;
  theme: {
    preset: ThemePreset;
    mode: ThemeMode;
    accent: string;
    backgroundType: BackgroundType;
    backgroundValue: string;
    fontScale: number;
  };
  search: {
    providerId: SearchProviderId;
    customTemplate: string;
  };
  screenshot: {
    copyToClipboard: boolean;
  };
  widgets: WidgetConfig[];
  notes: string;
  speedDial: SpeedDialLink[];
};

export const SEARCH_PROVIDERS: Array<{
  id: SearchProviderId;
  label: string;
  template?: string;
  extensionOnly?: boolean;
}> = [
  {
    id: "browser",
    label: "Browser default",
    extensionOnly: true,
  },
  {
    id: "duckduckgo",
    label: "DuckDuckGo",
    template: "https://duckduckgo.com/?q={query}",
  },
  {
    id: "brave",
    label: "Brave Search",
    template: "https://search.brave.com/search?q={query}",
  },
  {
    id: "ecosia",
    label: "Ecosia",
    template: "https://www.ecosia.org/search?q={query}",
  },
  {
    id: "custom",
    label: "Custom template",
    template: "https://example.com/search?q={query}",
  },
];

export const THEME_PRESETS: Record<
  Exclude<ThemePreset, "default">,
  {
    label: string;
    mode: ThemeMode;
    accent: string;
    backgroundType: BackgroundType;
    backgroundValue: string;
  }
> = {
  hacker: {
    label: "Hacker",
    mode: "dark",
    accent: "#33ff66",
    backgroundType: "solid",
    backgroundValue: "#020403",
  },
  paper: {
    label: "Paper",
    mode: "light",
    accent: "#9a3412",
    backgroundType: "solid",
    backgroundValue: "#f4ecd8",
  },
  midnight: {
    label: "Midnight",
    mode: "dark",
    accent: "#38bdf8",
    backgroundType: "gradient",
    backgroundValue: "linear-gradient(145deg, #0f172a 0%, #1e293b 45%, #0ea5e9 160%)",
  },
};

export const DEFAULT_SETTINGS: HotTabSettings = {
  version: 1,
  theme: {
    preset: "default",
    mode: "system",
    accent: "#38bdf8",
    backgroundType: "gradient",
    backgroundValue: "linear-gradient(145deg, #0f172a 0%, #1e293b 45%, #0ea5e9 160%)",
    fontScale: 1,
  },
  search: {
    providerId: "browser",
    customTemplate: "https://duckduckgo.com/?q={query}",
  },
  screenshot: {
    copyToClipboard: false,
  },
  widgets: [
    { id: "search", type: "search", size: "l", visible: true, order: 0 },
    { id: "clock", type: "clock", size: "m", visible: true, order: 1 },
    { id: "speedDial", type: "speedDial", size: "l", visible: true, order: 2 },
    { id: "notes", type: "notes", size: "m", visible: true, order: 3 },
    { id: "bookmarks", type: "bookmarks", size: "l", visible: true, order: 4 },
    { id: "topSites", type: "topSites", size: "l", visible: true, order: 5 },
  ],
  notes: "",
  speedDial: [
    { id: "mdn", title: "MDN", url: "https://developer.mozilla.org/" },
    { id: "github", title: "GitHub", url: "https://github.com/" },
    { id: "wikipedia", title: "Wikipedia", url: "https://wikipedia.org/" },
  ],
};

const PRESET_IDS: ThemePreset[] = ["default", "hacker", "paper", "midnight"];

export function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function applyThemePreset(settings: HotTabSettings, preset: ThemePreset): HotTabSettings {
  if (preset === "default") {
    return {
      ...settings,
      theme: { ...settings.theme, preset: "default" },
    };
  }

  const values = THEME_PRESETS[preset];
  return {
    ...settings,
    theme: {
      ...settings.theme,
      preset,
      mode: values.mode,
      accent: values.accent,
      backgroundType: values.backgroundType,
      backgroundValue: values.backgroundValue,
    },
  };
}

export function normalizeSettings(raw: unknown): HotTabSettings {
  if (!raw || typeof raw !== "object") {
    return sanitizeForPlatform(structuredClone(DEFAULT_SETTINGS));
  }

  const input = raw as Partial<HotTabSettings> & {
    theme?: Partial<HotTabSettings["theme"]>;
    screenshot?: Partial<HotTabSettings["screenshot"]>;
  };
  const base = structuredClone(DEFAULT_SETTINGS);
  const preset =
    input.theme?.preset && PRESET_IDS.includes(input.theme.preset)
      ? input.theme.preset
      : base.theme.preset;

  let theme: HotTabSettings["theme"] = {
    preset,
    mode: input.theme?.mode ?? base.theme.mode,
    accent: input.theme?.accent ?? base.theme.accent,
    backgroundType: input.theme?.backgroundType ?? base.theme.backgroundType,
    backgroundValue: input.theme?.backgroundValue ?? base.theme.backgroundValue,
    fontScale: clamp(input.theme?.fontScale ?? base.theme.fontScale, 0.85, 1.35),
  };

  if (preset !== "default") {
    const values = THEME_PRESETS[preset];
    theme = {
      ...theme,
      mode: values.mode,
      accent: values.accent,
      backgroundType: values.backgroundType,
      backgroundValue: values.backgroundValue,
    };
  }

  return sanitizeForPlatform({
    version: 1,
    theme,
    search: {
      providerId: resolveProviderId(input.search?.providerId),
      customTemplate: input.search?.customTemplate ?? base.search.customTemplate,
    },
    screenshot: {
      copyToClipboard:
        typeof input.screenshot?.copyToClipboard === "boolean"
          ? input.screenshot.copyToClipboard
          : base.screenshot.copyToClipboard,
    },
    widgets: mergeWidgetConfigs(input.widgets),
    notes: typeof input.notes === "string" ? input.notes : base.notes,
    speedDial: Array.isArray(input.speedDial)
      ? input.speedDial
          .filter((item) => item && typeof item.url === "string")
          .map((item) => ({
            id: item.id || createId("link"),
            title: item.title || item.url,
            url: item.url,
          }))
      : base.speedDial,
  });
}

function resolveProviderId(raw: unknown): SearchProviderId {
  const match = SEARCH_PROVIDERS.find((provider) => provider.id === raw);
  return match?.id ?? DEFAULT_SETTINGS.search.providerId;
}

/** Clamp extension-only search providers when running outside Chrome. */
function sanitizeForPlatform(settings: HotTabSettings): HotTabSettings {
  if (settings.search.providerId === "browser" && !isChromeExtension()) {
    return {
      ...settings,
      search: { ...settings.search, providerId: "duckduckgo" },
    };
  }
  return settings;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keep known widgets from import, then append any missing default types. */
export function mergeWidgetConfigs(input: unknown): WidgetConfig[] {
  const base = structuredClone(DEFAULT_SETTINGS.widgets);
  if (!Array.isArray(input) || input.length === 0) {
    return base;
  }

  const normalized: WidgetConfig[] = [];
  for (const [index, widget] of input.entries()) {
    if (!widget || typeof widget !== "object") continue;
    const raw = widget as Partial<WidgetConfig>;
    if (!isWidgetType(raw.type)) continue;
    normalized.push({
      id: typeof raw.id === "string" && raw.id ? raw.id : createId("widget"),
      type: raw.type,
      size: raw.size === "s" || raw.size === "m" || raw.size === "l" ? raw.size : "m",
      visible: raw.visible !== false,
      order: typeof raw.order === "number" ? raw.order : index,
    });
  }

  if (normalized.length === 0) {
    return base;
  }

  const present = new Set(normalized.map((widget) => widget.type));
  let nextOrder = Math.max(...normalized.map((widget) => widget.order)) + 1;
  for (const def of base) {
    if (!present.has(def.type)) {
      normalized.push({ ...def, order: nextOrder });
      nextOrder += 1;
    }
  }

  return normalized.sort((a, b) => a.order - b.order);
}

export function resolveBackground(settings: HotTabSettings): string {
  const { backgroundType, backgroundValue } = settings.theme;
  if (backgroundType === "image") {
    return `center / cover no-repeat url("${backgroundValue}")`;
  }
  return backgroundValue;
}

export function resolveSearchTemplate(settings: HotTabSettings): string | null {
  if (settings.search.providerId === "browser") return null;
  if (settings.search.providerId === "custom") {
    return settings.search.customTemplate;
  }
  return (
    SEARCH_PROVIDERS.find((provider) => provider.id === settings.search.providerId)?.template ??
    null
  );
}
