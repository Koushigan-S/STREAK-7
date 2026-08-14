import creatureGreen from './assets/creature.png';
import creatureOrange from './assets/creature-oranage.png';

export const updateFavicon = (themeKey: string) => {
  try {
    let faviconLink = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!faviconLink) {
      faviconLink = document.createElement('link');
      faviconLink.rel = 'icon';
      document.head.appendChild(faviconLink);
    }
    faviconLink.href = themeKey === 'naruto' ? creatureOrange : creatureGreen;
  } catch (e) {
    console.error('Error updating favicon:', e);
  }
};

export const getCreatureImage = (): string => {
  try {
    const theme = localStorage.getItem('streak7_theme_palette') || 'naruto';
    return theme === 'naruto' ? creatureOrange : creatureGreen;
  } catch (e) {
    return creatureOrange;
  }
};
