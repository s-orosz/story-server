import { useEffect, useState } from "react";

const THEME_STORAGE_KEY = "story-server:theme";

export const THEME_OPTIONS = [
  { id: "default", label: "Original" },
  { id: "minimal-editorial", label: "Minimal Editorial" },
  { id: "personal-desktop", label: "Personal Desktop" },
  { id: "dark-gallery", label: "Dark Gallery" },
] as const;

export type ThemeId = (typeof THEME_OPTIONS)[number]["id"];

function isThemeId(value: unknown): value is ThemeId {
  return THEME_OPTIONS.some((theme) => theme.id === value);
}

function loadTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(stored) ? stored : "default";
  } catch {
    return "default";
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeId>(loadTheme);
  const [themeSaveError, setThemeSaveError] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function chooseTheme(nextTheme: ThemeId) {
    setTheme(nextTheme);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      setThemeSaveError("");
    } catch {
      setThemeSaveError(
        "Theme changed, but this browser could not save your preference.",
      );
    }
  }

  return { theme, chooseTheme, themeSaveError };
}