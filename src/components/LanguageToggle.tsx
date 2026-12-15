import React from 'react';
import { Globe } from 'lucide-react';
import type { Lang } from '../i18n';

interface LanguageToggleProps {
  lang: Lang;
  onChange: (next: Lang) => void;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ lang, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(lang === 'en' ? 'am' : 'en')}
    aria-label="Toggle language between English and Amharic"
    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E7E0D5] bg-white px-3.5 py-2 text-sm font-semibold text-[#171717] shadow-xs transition hover:border-[#171717] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C83E1B]"
  >
    <Globe className="h-4 w-4 text-[#C83E1B]" />
    <span>{lang === 'en' ? 'አማርኛ' : 'English'}</span>
  </button>
);
