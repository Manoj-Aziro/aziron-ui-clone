import anthropicIcon from '@/assets/svg/anthropic.svg';
import chatGptIcon from '@/assets/svg/chatGpt.svg';

export function ProviderIcon({ provider, className }) {
  if (provider === 'anthropic') {
    return <img src={anthropicIcon} alt="Anthropic" className={className} style={{ width: 20, height: 20 }} />;
  }
  if (provider === 'openai') {
    return <img src={chatGptIcon} alt="OpenAI" className={className} style={{ width: 20, height: 20 }} />;
  }
  return null;
}
