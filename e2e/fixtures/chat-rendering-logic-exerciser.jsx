import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

import rootReducer from '/src/redux/reducer.js';
import { ResizableLayoutContext } from '/src/hooks/use-resizable-layout.js';
import ChatMessageItem from '/src/components/chat/ChatMessageItem.jsx';

const waitFor = async (predicate, timeoutMs = 5000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => window.setTimeout(resolve, 25));
  }
  throw new Error('Timed out waiting for chat rendering logic exerciser');
};

const renderAgentMessage = async (content, id) => {
  const host = document.createElement('div');
  host.dataset.testid = `chat-rendering-logic-${id}`;
  document.body.appendChild(host);

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  const root = createRoot(host);
  root.render(
    <Provider store={store}>
      <ResizableLayoutContext.Provider value={{ closePan: () => {}, isFullWidth: false }}>
        <ChatMessageItem
          message={{ id, sender: 'agent', data: content, error: false }}
          showActions={false}
        />
      </ResizableLayoutContext.Provider>
    </Provider>
  );

  return host;
};

export async function exerciseMarkdownRendering() {
  const host = await renderAgentMessage(
    [
      '# Rendered Heading',
      '',
      'This is **bolded text** and `inlineCode` in a paragraph.',
      '',
      '- First bullet',
      '- Second bullet',
      '',
      '> A quoted insight.',
      '',
      '[Example Link](https://example.com)',
    ].join('\n'),
    'markdown'
  );

  await waitFor(() => host.textContent?.includes('Rendered Heading'));
  const heading = host.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]');

  return {
    heading: heading?.textContent || host.textContent || '',
    strong: host.querySelector('strong')?.textContent || '',
    code: host.querySelector('code')?.textContent || '',
    listItems: [...host.querySelectorAll('li')].map((item) => item.textContent || ''),
    blockquote: host.querySelector('blockquote')?.textContent || '',
    linkHref: host.querySelector('a')?.getAttribute('href') || '',
  };
}

export async function exerciseJsonRendererFence() {
  const spec = {
    root: 'root-1',
    elements: {
      'root-1': {
        type: 'root',
        props: { title: 'Analytics Dashboard' },
        children: ['txt-1', 'area-1', 'bar-1', 'pie-1', 'tbl-1'],
      },
      'txt-1': { type: 'text', props: { text: 'Rendered analytics summary.' } },
      'area-1': { type: 'areachart', props: { data: [{ label: 'Jan', value: 3 }] } },
      'bar-1': { type: 'barchart', props: { data: [{ label: 'Jan', value: 7 }] } },
      'pie-1': { type: 'piechart', props: { data: [{ name: 'A', value: 30 }] } },
      'tbl-1': {
        type: 'table',
        props: {
          columns: [
            { key: 'name', label: 'Product' },
            { key: 'sales', label: 'Sales' },
          ],
          rows: [{ name: 'Pro Plan', sales: 320 }],
        },
      },
    },
  };

  const host = await renderAgentMessage(
    `Here is the rendered output:\n\n\`\`\`json-renderer\n${JSON.stringify(spec)}\n\`\`\`\n`,
    'json-renderer'
  );

  await waitFor(() => host.querySelector('[data-testid="chart-areachart"]'));

  return {
    areaChart: Boolean(host.querySelector('[data-testid="chart-areachart"]')),
    barChart: Boolean(host.querySelector('[data-testid="chart-barchart"]')),
    pieChart: Boolean(host.querySelector('[data-testid="chart-piechart"]')),
    text: host.textContent || '',
  };
}
