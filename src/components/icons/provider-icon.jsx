import anthropicIcon from '@/assets/svg/claude-vector-icon.svg';
import azironIcon from '@/assets/svg/aziron.svg';
import chatGptIcon from '@/assets/svg/chatGpt.svg';
import githubIcon from '@/assets/svg/github.svg';
import chatGptIconLight from '@/assets/svg/openai-vector-icon.svg';
import { MousePointer2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import PropTypes from 'prop-types';

// Kimi (Moonshot AI) is drawn inline rather than imported as an asset so the
// crescent inherits currentColor and reads correctly in both light and dark.
function KimiMark({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Kimi (Moonshot)"
      className={className}
    >
      <path d="M20.3 14.9A8.6 8.6 0 0 1 9.1 3.7a8.6 8.6 0 1 0 11.2 11.2Z" fill="currentColor" />
      <circle cx="17.4" cy="6.6" r="2.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

KimiMark.propTypes = {
  className: PropTypes.string,
};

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
  if (provider === 'kimi' || provider === 'moonshot') {
    return <KimiMark className={className} />;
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
