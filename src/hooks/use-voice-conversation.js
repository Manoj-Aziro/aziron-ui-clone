// Legacy compatibility shim.
// Live voice now runs through the shared Realtime flow exposed by useVoiceRealtime.
export { useVoiceRealtime as useVoiceConversation } from './use-voice-realtime';
