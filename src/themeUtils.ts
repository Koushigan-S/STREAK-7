import creatureGreen from './assets/creature.png';
import creatureOrange from './assets/creature-oranage.png';
import { ThemePalette } from './types';

const THEME_CREATURES: Record<ThemePalette, string> = {
  naruto: creatureOrange,
  green: creatureGreen,
  burgundy: creatureGreen,
  cyan: creatureGreen,
};

const THEME_META_COLORS: Record<ThemePalette, string> = {
  naruto: '#FF6B00',
  green: '#58CC02',
  burgundy: '#B91C45',
  cyan: '#00B4D8',
};

export const getSavedTheme = (): ThemePalette => {
  try {
    const saved = localStorage.getItem('streak7_theme_palette');
    if (saved && saved in THEME_CREATURES) {
      return saved as ThemePalette;
    }
    return 'naruto';
  } catch {
    return 'naruto';
  }
};

export const applyTheme = (themeKey: ThemePalette): void => {
  try {
    document.documentElement.setAttribute('data-theme', themeKey);
    localStorage.setItem('streak7_theme_palette', themeKey);

    let faviconLink = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!faviconLink) {
      faviconLink = document.createElement('link');
      faviconLink.rel = 'icon';
      document.head.appendChild(faviconLink);
    }
    faviconLink.href = THEME_CREATURES[themeKey] ?? creatureOrange;

    const themeMeta = document.querySelector("meta[name='theme-color']") as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = THEME_META_COLORS[themeKey] ?? '#FF6B00';
    }
  } catch (err) {
    console.error('Error applying theme:', err);
  }
};

export const getCreatureImage = (): string => {
  const theme = getSavedTheme();
  return THEME_CREATURES[theme] ?? creatureOrange;
};
