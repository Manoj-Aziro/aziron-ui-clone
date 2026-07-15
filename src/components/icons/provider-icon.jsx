import anthropicIcon from '@/assets/svg/claude-vector-icon.svg';
import azironIcon from '@/assets/svg/aziron.svg';
import chatGptIcon from '@/assets/svg/chatGpt.svg';
import githubIcon from '@/assets/svg/github.svg';
import chatGptIconLight from '@/assets/svg/openai-vector-icon.svg';
import { MousePointer2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import PropTypes from 'prop-types';

export function ProviderIcon({ provider, className }) {
  const { resolvedTheme } = useTheme();
  const isDark = !!resolvedTheme?.includes('dark');

  if (provider === 'anthropic') {
    return <img src={anthropicIcon} alt="Anthropic" className={className} />;
  }
  if (provider === 'openai') {
    return <img src={isDark ? chatGptIcon : chatGptIconLight} alt="OpenAI" className={className} />;
  }
  // Skill-target tokens reuse provider marks; Cursor uses a neutral pointer mark.
  if (provider === 'claude') {
    return <img src={anthropicIcon} alt="Claude" className={className} />;
  }
  if (provider === 'codex') {
    return <img src={isDark ? chatGptIcon : chatGptIconLight} alt="Codex" className={className} />;
  }
  if (provider === 'copilot' || provider === 'github-copilot') {
    return <img src={githubIcon} alt="GitHub Copilot" className={className} />;
  }
  if (provider === 'cursor') {
    return <MousePointer2 aria-label="Cursor" className={className} />;
  }
  if (provider === 'aziron') {
    return <img src={azironIcon} alt="Aziron" className={className} />;
  }
  return null;
}

ProviderIcon.propTypes = {
  provider: PropTypes.string.isRequired,
  className: PropTypes.string,
};
