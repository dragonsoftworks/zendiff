import { loadTranslations } from "@angular/localize";

// The only list of languages; adding one = <locale>.json + its registerLocaleData import + an entry here.
export const LOCALES = ["en"] as const;
export type AppLocale = (typeof LOCALES)[number];

const COOKIE = "locale";

function isLocale(value: string | undefined): value is AppLocale {
  return LOCALES.some((l) => l === value);
}

/** The stored choice, else the browser language, else `en`. */
export function pickLocale(
  cookies: string,
  browserLanguage: string,
): AppLocale {
  const stored = cookies
    .split(";")
    .map((c) => c.trim().split("="))
    .find(([name]) => name === COOKIE)?.[1];
  if (isLocale(stored)) return stored;
  const base = browserLanguage.toLowerCase().split("-")[0];
  return isLocale(base) ? base : "en";
}

function readTranslations(
  file: unknown,
  locale: string,
): Record<string, string> {
  if (typeof file === "object" && file !== null && "translations" in file) {
    const { translations } = file;
    if (typeof translations === "object" && translations !== null) {
      const result: Record<string, string> = {};
      for (const [id, text] of Object.entries(translations)) {
        if (typeof text === "string") result[id] = text;
      }
      return result;
    }
  }
  throw new Error(`Malformed translations for ${locale}`);
}

/** Fetches `/assets/i18n/<locale>.json` and loads its translations. */
export async function loadMessages(locale: string): Promise<void> {
  const response = await fetch(`/assets/i18n/${locale}.json`);
  if (!response.ok) {
    throw new Error(
      `Failed to load translations for ${locale} (HTTP ${response.status})`,
    );
  }
  const file: unknown = await response.json();
  loadTranslations(readTranslations(file, locale));
}

/** Registers date and number data for the locale and loads its translations; call before bootstrap. */
export async function startLocale(): Promise<AppLocale> {
  const locale = pickLocale(document.cookie, navigator.language);
  document.documentElement.lang = locale;
  if (locale === "en") return locale;
  // Per added language: import its data from "@angular/common/locales/<locale>" and register it here.
  try {
    await loadMessages(locale);
    return locale;
  } catch {
    document.documentElement.lang = "en";
    return "en";
  }
}

/** Stores the choice in a cookie (host-wide, so it survives a changing port) and reloads: one build, one locale per start. */
export function switchLocale(locale: AppLocale): void {
  document.cookie = `${COOKIE}=${locale}; path=/; max-age=31536000; SameSite=Strict`;
  location.reload();
}
