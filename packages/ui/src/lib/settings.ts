import { isChromeExtension } from "./platform";

export type ThemeMode = "light" | "dark" | "system";
export type ThemePreset = "default" | "hacker" | "paper" | "midnight";
export type BackgroundType = "gradient" | "solid" | "image";
export type WidgetSize = "s" | "m" | "l";
export type WidgetType =
  | "search"
  | "clock"
  | "speedDial"
  | "notes"
  | "bookmarks"
  | "topSites"
  | "googleKeep";

export const EXTENSION_ONLY_WIDGET_TYPES: readonly WidgetType[] = [
  "bookmarks",
  "topSites",
  "googleKeep",
];
export const MULTI_INSTANCE_WIDGET_TYPES: readonly WidgetType[] = ["notes", "speedDial"];
export const MAX_INSTANCES_PER_MULTI_TYPE = 4;

export function isExtensionOnlyWidget(type: WidgetType): boolean {
  return EXTENSION_ONLY_WIDGET_TYPES.includes(type);
}

export function isMultiInstanceWidget(type: WidgetType): boolean {
  return MULTI_INSTANCE_WIDGET_TYPES.includes(type);
}

export function maxInstancesForType(type: WidgetType): number {
  return isMultiInstanceWidget(type) ? MAX_INSTANCES_PER_MULTI_TYPE : 1;
}

const VALID_WIDGET_TYPES: readonly WidgetType[] = [
  "search",
  "clock",
  "speedDial",
  "notes",
  "bookmarks",
  "topSites",
  "googleKeep",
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
  version: 2;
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
  notesById: Record<string, string>;
  speedDialById: Record<string, SpeedDialLink[]>;
};

/** Legacy v1 shape still accepted by normalizeSettings. */
type LegacySettingsInput = Partial<HotTabSettings> & {
  theme?: Partial<HotTabSettings["theme"]>;
  screenshot?: Partial<HotTabSettings["screenshot"]>;
  notes?: string;
  speedDial?: SpeedDialLink[];
  notesById?: Record<string, string>;
  speedDialById?: Record<string, SpeedDialLink[]>;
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

const DEFAULT_SPEED_DIAL: SpeedDialLink[] = [
  { id: "mdn", title: "MDN", url: "https://developer.mozilla.org/" },
  { id: "github", title: "GitHub", url: "https://github.com/" },
  { id: "wikipedia", title: "Wikipedia", url: "https://wikipedia.org/" },
];

export const DEFAULT_SETTINGS: HotTabSettings = {
  version: 2,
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
    { id: "googleKeep", type: "googleKeep", size: "m", visible: false, order: 6 },
  ],
  notesById: { notes: "" },
  speedDialById: { speedDial: structuredClone(DEFAULT_SPEED_DIAL) },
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

export function canAddWidget(settings: HotTabSettings, type: WidgetType): boolean {
  if (isExtensionOnlyWidget(type) && !isChromeExtension()) return false;
  const count = settings.widgets.filter((widget) => widget.type === type).length;
  return count < maxInstancesForType(type);
}

export function addWidgetInstance(settings: HotTabSettings, type: WidgetType): HotTabSettings {
  if (!canAddWidget(settings, type)) return settings;

  const id = createId(type);
  const order =
    settings.widgets.length === 0
      ? 0
      : Math.max(...settings.widgets.map((widget) => widget.order)) + 1;
  const size: WidgetSize =
    type === "clock" || type === "notes" || type === "googleKeep" ? "m" : "l";

  const next: HotTabSettings = {
    ...settings,
    widgets: [...settings.widgets, { id, type, size, visible: true, order }],
    notesById: { ...settings.notesById },
    speedDialById: { ...settings.speedDialById },
  };

  if (type === "notes") {
    next.notesById[id] = "";
  }
  if (type === "speedDial") {
    next.speedDialById[id] = [];
  }

  return next;
}

export function removeWidgetInstance(settings: HotTabSettings, id: string): HotTabSettings {
  if (!settings.widgets.some((widget) => widget.id === id)) return settings;

  const widgets = settings.widgets
    .filter((widget) => widget.id !== id)
    .sort((a, b) => a.order - b.order)
    .map((widget, order) => ({ ...widget, order }));

  const notesById = { ...settings.notesById };
  const speedDialById = { ...settings.speedDialById };
  delete notesById[id];
  delete speedDialById[id];

  return {
    ...settings,
    widgets,
    notesById,
    speedDialById,
  };
}

export function labelForWidgetType(type: WidgetType): string {
  switch (type) {
    case "search":
      return "Search";
    case "clock":
      return "Clock";
    case "speedDial":
      return "Speed dial";
    case "notes":
      return "Notes";
    case "bookmarks":
      return "Bookmarks";
    case "topSites":
      return "Top sites";
    case "googleKeep":
      return "Google Keep";
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

/** Distinguish duplicates as “Notes”, “Notes 2”, … */
export function labelForWidgetInstance(widgets: WidgetConfig[], widget: WidgetConfig): string {
  const base = labelForWidgetType(widget.type);
  const same = [...widgets]
    .filter((entry) => entry.type === widget.type)
    .sort((a, b) => a.order - b.order);
  if (same.length <= 1) return base;
  const index = same.findIndex((entry) => entry.id === widget.id);
  return index <= 0 ? base : `${base} ${index + 1}`;
}

export function normalizeSettings(raw: unknown): HotTabSettings {
  if (!raw || typeof raw !== "object") {
    return sanitizeForPlatform(structuredClone(DEFAULT_SETTINGS));
  }

  const input = raw as LegacySettingsInput;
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

  const widgets = mergeWidgetConfigs(input.widgets);

  return sanitizeForPlatform({
    version: 2,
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
    widgets,
    notesById: buildNotesById(widgets, input),
    speedDialById: buildSpeedDialById(widgets, input),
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

function normalizeSpeedDialLinks(raw: unknown): SpeedDialLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item) => item && typeof item === "object" && typeof (item as SpeedDialLink).url === "string",
    )
    .map((item) => {
      const link = item as Partial<SpeedDialLink>;
      return {
        id: typeof link.id === "string" && link.id ? link.id : createId("link"),
        title: link.title || link.url || "",
        url: link.url!,
      };
    });
}

function buildNotesById(
  widgets: WidgetConfig[],
  input: LegacySettingsInput,
): Record<string, string> {
  const notesWidgets = widgets.filter((widget) => widget.type === "notes");
  const incoming = input.notesById && typeof input.notesById === "object" ? input.notesById : null;
  const legacyNotes = typeof input.notes === "string" ? input.notes : "";
  const result: Record<string, string> = {};

  for (const [index, widget] of notesWidgets.entries()) {
    const fromMap = incoming?.[widget.id];
    if (typeof fromMap === "string") {
      result[widget.id] = fromMap;
    } else if (index === 0 && !incoming) {
      result[widget.id] = legacyNotes;
    } else {
      result[widget.id] = "";
    }
  }

  return result;
}

function buildSpeedDialById(
  widgets: WidgetConfig[],
  input: LegacySettingsInput,
): Record<string, SpeedDialLink[]> {
  const dialWidgets = widgets.filter((widget) => widget.type === "speedDial");
  const incoming =
    input.speedDialById && typeof input.speedDialById === "object" ? input.speedDialById : null;
  const legacyDial = Array.isArray(input.speedDial)
    ? normalizeSpeedDialLinks(input.speedDial)
    : structuredClone(DEFAULT_SPEED_DIAL);
  const result: Record<string, SpeedDialLink[]> = {};

  for (const [index, widget] of dialWidgets.entries()) {
    const fromMap = incoming?.[widget.id];
    if (Array.isArray(fromMap)) {
      result[widget.id] = normalizeSpeedDialLinks(fromMap);
    } else if (index === 0 && !incoming) {
      result[widget.id] = legacyDial;
    } else {
      result[widget.id] = [];
    }
  }

  return result;
}

/** Keep known widgets from import, collapse over-cap duplicates, append missing defaults. */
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

  const counts = new Map<WidgetType, number>();
  const collapsed: WidgetConfig[] = [];
  for (const widget of normalized.sort((a, b) => a.order - b.order)) {
    const count = counts.get(widget.type) ?? 0;
    if (count >= maxInstancesForType(widget.type)) continue;
    counts.set(widget.type, count + 1);
    collapsed.push(widget);
  }

  let nextOrder =
    collapsed.length > 0 ? Math.max(...collapsed.map((widget) => widget.order)) + 1 : 0;
  for (const def of base) {
    if ((counts.get(def.type) ?? 0) === 0) {
      collapsed.push({ ...def, order: nextOrder });
      counts.set(def.type, 1);
      nextOrder += 1;
    }
  }

  return collapsed.sort((a, b) => a.order - b.order);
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
