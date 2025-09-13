import fa from '../locales/fa.json';
import en from '../locales/en.json';
import { Language } from '../types/User';

type Dict = typeof fa;

const locales: Record<Language, Dict> = {
  fa,
  en,
};

export class I18nService {
  constructor(private readonly defaultLang: Language = 'fa') {}

  t(lang: Language, key: keyof Dict, vars?: Record<string, string | number>): string {
    const raw = locales[lang]?.[key] || locales[this.defaultLang][key] || key;

    return vars
      ? Object.entries(vars).reduce(
          (acc, [k, v]) => acc.replace(`{{${k}}}`, String(v)),
          raw
        )
      : raw;
  }
}