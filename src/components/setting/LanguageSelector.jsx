import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { LANGUAGES } from '@/constants/theme-options';

import { useEffect } from 'react';

export default function LanguageSelector() {
  const { t, i18n } = useTranslation('settings');

  // Set default language to English on mount if not already set
  useEffect(() => {
    if (!i18n.language || i18n.language === 'dev' || i18n.language === 'cimode') {
      i18n.changeLanguage('en');
    }
  }, [i18n]);

  const handleLanguageChange = (languageCode) => {
    i18n.changeLanguage(languageCode);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-foreground">{t('language.title')}</h3>
        <p className="text-sm text-muted-foreground mt-1">{t('language.description')}</p>
      </div>
      <RadioGroup value={i18n.language} onValueChange={handleLanguageChange} className="grid gap-3">
        {LANGUAGES.map((language) => (
          <div key={language.code} className="flex items-center space-x-2">
            <RadioGroupItem value={language.code} id={language.code} />
            <Label
              htmlFor={language.code}
              className="flex items-center gap-2 cursor-pointer font-normal text-foreground"
            >
              <span className="text-2xl">{language.flag}</span>
              <span>
                {language.nativeName}
                {language.code !== language.nativeName.toLowerCase().slice(0, 2) && (
                  <span className="text-muted-foreground ml-1">({language.flag})</span>
                )}
              </span>
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}
