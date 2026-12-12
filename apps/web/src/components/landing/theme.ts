/** Landing-page light/dark theme: stored per browser, defaults to the system setting. */
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'scanzaa-theme';

/**
 * Runs inline before the page paints (no flash of the wrong theme). Kept tiny and dependency-free.
 * Sets <html data-theme>, which globals.css uses to re-point the colour tokens.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
