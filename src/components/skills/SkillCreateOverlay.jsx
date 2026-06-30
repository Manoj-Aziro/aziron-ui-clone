import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { validateSkillMetadata } from '@/components/skills/utils/skillValidation';

export function SkillCreateOverlay({ open, onCancel, onSubmit }) {
  const { t } = useTranslation('skills');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationKey = validateSkillMetadata({ name, description });

    if (validationKey) {
      setError(t(validationKey));
      return;
    }

    onSubmit({ name: name.trim(), description: description.trim() });
  };

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-lg"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-3 top-3 h-8 w-8 text-muted-foreground hover:text-foreground"
          onClick={onCancel}
          aria-label={t('overlay.close')}
        >
          <X className="h-4 w-4" />
        </Button>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">{t('overlay.title')}</h2>
          <p className="pr-8 text-sm text-muted-foreground">{t('overlay.description')}</p>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="skill-create-name">{t('overlay.nameLabel')}</Label>
            <Input
              id="skill-create-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('overlay.namePlaceholder')}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="skill-create-description">{t('overlay.descriptionLabel')}</Label>
            <Textarea
              id="skill-create-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('overlay.descriptionPlaceholder')}
              className="min-h-24"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button type="button" variant="ghost" onClick={onCancel}>
            <ArrowLeft className="h-4 w-4" />
            {t('overlay.back')}
          </Button>
          <Button type="submit" variant="primary">
            {t('overlay.continue')}
          </Button>
        </div>
      </form>
    </div>
  );
}

SkillCreateOverlay.propTypes = {
  open: PropTypes.bool.isRequired,
  onCancel: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};
