import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
];

export default function LanguageSelector() {
  const { t, i18n } = useTranslation('settings');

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
                  <span className="text-muted-foreground ml-1">({language.name})</span>
                )}
              </span>
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}
