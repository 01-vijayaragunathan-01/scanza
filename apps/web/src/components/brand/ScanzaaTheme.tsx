import { display, rubik } from '@/app/fonts';
import { themeScript } from './theme';

/** Classes that turn on the Scanzaa look on <html>: the font variables and `.scanzaa-ui` (globals.css). */
export const SCANZAA_UI_CLASSES = `${display.variable} ${rubik.variable} scanzaa-ui`;

/**
 * Put once in every Scanzaa layout (landing, sign-in, dashboards; never restaurant sites). Before the first paint
 * it applies the saved/system light or dark theme and the Scanzaa fonts to <html>, so portals (toasts, menus,
 * dialogs) match too. Static string, no user input.
 */
export function ScanzaaTheme() {
  return <script dangerouslySetInnerHTML={{ __html: themeScript(SCANZAA_UI_CLASSES) }} />;
}
