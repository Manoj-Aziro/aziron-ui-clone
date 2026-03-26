import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';

const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
];

export default function LanguageSelect({ className = '' }) {
  const { i18n } = useTranslation();

  return (
    <div className={`flex items-center gap-2 px-2 ${className}`}>
      <div className="w-40">
        <Select value={i18n.language} onValueChange={(val) => i18n.changeLanguage(val)}>
          <SelectTrigger showChevron>
            <SelectValue>
              {(() => {
                const code = (i18n.language || '').slice(0, 2);
                const lang = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
                return (
                  <span className="flex items-center gap-2">
                    <span className="text-lg">{lang.flag}</span>
                    <span className="truncate">{lang.nativeName}</span>
                  </span>
                );
              })()}
            </SelectValue>
          </SelectTrigger>

          <SelectContent>
            {LANGUAGES.map((language) => (
              <SelectItem key={language.code} value={language.code}>
                <span className="flex items-center gap-2">
                  <span className="text-lg">{language.flag}</span>
                  <span>{language.nativeName}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
