import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { LANGUAGES } from '@/constants/theme-options';

export default function LanguageSelect({ className = '' }) {
  const { i18n } = useTranslation();

  const code = ((i18n.language || '').slice(0, 2) || 'en').toLowerCase();

  const lang = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

  return (
    <div className={`flex items-center gap-2 px-2 ${className}`}>
      <div className="w-24">
        <Select value={i18n.language} onValueChange={(val) => i18n.changeLanguage(val)}>
          <SelectTrigger showChevron className="bg-none">
            <SelectValue>
              <span className="flex items-center gap-2">
                <span className="text-lg">{lang.flag}</span>

                <span className="font-medium text-sm tracking-wide lowercase">{code}</span>
              </span>
            </SelectValue>
          </SelectTrigger>

          <SelectContent>
            {LANGUAGES.map((language) => (
              <SelectItem key={language.code} value={language.code}>
                <span className="text-lg">{language.flag}</span>

                <span className="font-medium text-sm lowercase ml-2">{language.code}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
