export type RuntimePlatform = "electron" | "expo-android" | "chrome" | "web";

declare global {
  interface Window {
    magicDesktop?: {
      getAppVersion: () => Promise<string>;
      minimize: () => Promise<void>;
      openExternal: (url: string) => Promise<boolean>;
    };
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

export function detectPlatform(): RuntimePlatform {
  if (typeof window === "undefined") return "web";
  if (window.magicDesktop) return "electron";
  if (window.ReactNativeWebView) return "expo-android";
  if (typeof chrome !== "undefined" && chrome.runtime?.id) return "chrome";
  return "web";
}

export function isElectron(): boolean {
  return detectPlatform() === "electron";
}

export function isExpoAndroid(): boolean {
  return detectPlatform() === "expo-android";
}

export function isChromeExtension(): boolean {
  return detectPlatform() === "chrome";
}

export function platformLabel(platform: RuntimePlatform = detectPlatform()): string {
  switch (platform) {
    case "chrome":
      return "Extension";
    case "web":
      return "PWA";
    case "electron":
      return "Desktop";
    case "expo-android":
      return "Android";
    default:
      return platform;
  }
}
