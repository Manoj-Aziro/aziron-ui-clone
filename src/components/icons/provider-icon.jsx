import anthropicIcon from '@/assets/svg/claude-vector-icon.svg';
import chatGptIcon from '@/assets/svg/chatGpt.svg';
import chatGptIconLight from '@/assets/svg/openai-vector-icon.svg';
import { useTheme } from 'next-themes';

export function ProviderIcon({ provider, className }) {
  const { resolvedTheme } = useTheme();
  const isDark = !!resolvedTheme?.includes('dark');

  if (provider === 'anthropic') {
    return <img src={anthropicIcon} alt="Anthropic" className={className} />;
  }
  if (provider === 'openai') {
    return (
      <img src={!isDark ? chatGptIconLight : chatGptIcon} alt="OpenAI" className={className} />
    );
  }
  return null;
}
