import { createContext, useContext } from 'react';

/**
 * Context for agent chat-specific callbacks that custom message
 * components need (file preview, sidebar state, etc.).
 */
const AgentChatContext = createContext(null);

export function AgentChatProvider({ children, onFilePreview }) {
  return (
    <AgentChatContext.Provider value={{ onFilePreview }}>
      {children}
    </AgentChatContext.Provider>
  );
}

export function useAgentChat() {
  return useContext(AgentChatContext);
}
