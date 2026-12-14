/** Canonical enterprise theme taxonomy shared by the shell and settings view. */
export type ThemeId = 'dark' | 'light' | 'warmpaper' | 'highcontrast';

export const THEME_IDS: readonly ThemeId[] = ['dark', 'light', 'warmpaper', 'highcontrast'];

export const THEME_LABELS: Record<ThemeId, string> = {
  dark: 'Obsidian',
  light: 'Ivory',
  warmpaper: 'Warm Paper',
  highcontrast: 'High Contrast',
};

export const THEME_SETTINGS_LABELS: Record<ThemeId, string> = {
  dark: 'Obsidian Dark',
  light: 'Daylight Ivory',
  warmpaper: 'Warm Paper',
  highcontrast: 'High Contrast',
};

export function isThemeId(value: string): value is ThemeId {
  return (THEME_IDS as readonly string[]).includes(value);
}