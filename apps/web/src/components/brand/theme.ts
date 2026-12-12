/** Scanzaa light/dark theme (landing, sign-in, dashboards): stored per browser, defaults to the system setting. */
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'scanzaa-theme';

/**
 * Runs inline before the page paints (no flash of the wrong theme or font). Kept tiny and dependency-free.
 * Sets <html data-theme>, which globals.css uses to re-point the colour tokens, and adds the given classes to <html>
 * (ScanzaaTheme passes the Scanzaa font variables + `scanzaa-ui`). Restaurant sites never run it.
 */
export const themeScript = (classes = '') =>
  `(function(){var d=document.documentElement;${
    classes
      ? `d.classList.add(${classes
          .split(' ')
          .filter(Boolean)
          .map((c) => JSON.stringify(c))
          .join(',')});`
      : ''
  }try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.dataset.theme=t}catch(e){d.dataset.theme='light'}})()`;

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
