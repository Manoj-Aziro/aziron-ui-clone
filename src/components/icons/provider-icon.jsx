import anthropicIcon from '@/assets/svg/claude-vector-icon.svg';
import chatGptIcon from '@/assets/svg/chatGpt.svg';
import chatGptIconLight from '@/assets/svg/openai-vector-icon.svg';
import { useTheme } from 'next-themes';

export function ProviderIcon({ provider, className }) {
  const { resolvedTheme } = useTheme();
  const isDark = !!resolvedTheme?.includes('dark');

  if (provider === 'anthropic') {
    return (
      <img
        src={anthropicIcon}
        alt="Anthropic"
        className={className}
        style={{ width: 20, height: 20 }}
      />
    );
  }
  if (provider === 'openai') {
    return (
      <img
        src={!isDark ? chatGptIconLight : chatGptIcon}
        alt="OpenAI"
        className={className}
        style={{ width: 20, height: 20 }}
      />
    );
  }
  return null;
}
