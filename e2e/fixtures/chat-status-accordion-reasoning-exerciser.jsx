import React from 'react';
import { createRoot } from 'react-dom/client';

import { ChatStatusAccordion } from '/src/components/agent/ChatStatusAccordion.jsx';

const waitFor = async (predicate, timeoutMs = 3000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => window.setTimeout(resolve, 25));
  }
  throw new Error('Timed out waiting for streaming reasoning accordion');
};

export async function exerciseStreamingReasoningAccordion() {
  const host = document.createElement('div');
  host.id = 'chat-status-accordion-reasoning-harness';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <ChatStatusAccordion
      isStreaming
      steps={[
        { id: 'reasoning-1', content: 'Reasoning step one.' },
        { id: 'reasoning-2', content: 'Reasoning step two.' },
      ]}
    />
  );

  const row = await waitFor(() => host.querySelector('[data-testid="chat-status-reasoning-row"]'));
  const content = host.querySelector('[data-testid="chat-status-reasoning-content"]');
  const toggle = host.querySelector('[data-testid="chat-status-reasoning-toggle"]');

  return {
    contentVisible: Boolean(content),
    rowText: row?.textContent || '',
    toggleText: toggle?.textContent || '',
  };
}

export async function exerciseCompletedReasoningAccordion() {
  const host = document.createElement('div');
  host.id = 'chat-status-accordion-completed-harness';
  document.body.appendChild(host);

  const root = createRoot(host);
  root.render(
    <ChatStatusAccordion
      isStreaming={false}
      steps={[
        { id: 'reasoning-1', content: 'Reasoning step one.' },
        { id: 'reasoning-2', content: 'Reasoning step two.' },
      ]}
    />
  );

  const toggle = await waitFor(() =>
    host.querySelector('[data-testid="chat-status-reasoning-toggle"]')
  );
  const collapsedBeforeOpen = !host.querySelector('[data-testid="chat-status-reasoning-content"]');
  toggle.click();

  const row = await waitFor(() => host.querySelector('[data-testid="chat-status-reasoning-row"]'));
  const content = host.querySelector('[data-testid="chat-status-reasoning-content"]');

  return {
    collapsedBeforeOpen,
    contentVisibleAfterOpen: Boolean(content),
    rowText: row?.textContent || '',
    toggleText: toggle?.textContent || '',
  };
}
