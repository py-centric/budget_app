import { useCallback } from 'react';
import type { AppLanguage } from '../domain/types';
import {
  getLanguageOption,
  getMonthNameLocalized,
  resolveAppLanguage,
  translate,
  type TranslationKey,
} from '../domain/i18n';
import { useBudgetStore } from '../store/useBudgetStore';

export function useI18n() {
  const rawLang = useBudgetStore((s) => s.settings.language);
  const setLanguage = useBudgetStore((s) => s.setLanguage);
  const language: AppLanguage = resolveAppLanguage(rawLang);
  const option = getLanguageOption(language);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language]
  );

  const monthName = useCallback(
    (month1To12: number) => getMonthNameLocalized(month1To12, language),
    [language]
  );

  return {
    language,
    setLanguage,
    locale: option.locale,
    languageOption: option,
    t,
    monthName,
  };
}
