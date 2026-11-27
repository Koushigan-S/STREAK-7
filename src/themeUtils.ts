import creatureGreen from './assets/creature.png';
import creatureOrange from './assets/creature-oranage.png';
import { ThemePalette } from './types';

export const getSavedTheme = (): ThemePalette => {
  try {
    const saved = localStorage.getItem('streak7_theme_palette');
    return saved === 'green' ? 'green' : 'naruto';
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
    faviconLink.href = themeKey === 'naruto' ? creatureOrange : creatureGreen;

    const themeMeta = document.querySelector("meta[name='theme-color']") as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = themeKey === 'naruto' ? '#FF6B00' : '#58CC02';
    }
  } catch (err) {
    console.error('Error applying theme:', err);
  }
};

export const getCreatureImage = (): string => {
  return getSavedTheme() === 'naruto' ? creatureOrange : creatureGreen;
};
