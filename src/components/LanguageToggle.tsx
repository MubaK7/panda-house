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
    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/12 bg-[#1a1a22] px-3.5 py-2 text-sm font-semibold text-[#f5f5f7] transition hover:border-[#E5A024]/60 hover:text-[#E5A024]"
  >
    <Globe className="h-4 w-4 text-[#E5A024]" />
    <span>{lang === 'en' ? 'አማርኛ' : 'English'}</span>
  </button>
);
