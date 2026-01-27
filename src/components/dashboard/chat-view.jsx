import PropTypes from 'prop-types';

import { Thread } from '@/components/assistant-ui/thread';
import { Composer } from '@/components/assistant-ui/composer';
import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { conversationPropType, databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';
import { getLoadingMessage } from '@/utils/chat-loading';

function ChatView({
  conversation,
  selectedModel,
  onSelectModel,
  modelSections,
  isModelLoading,
  selectedTool,
  onSelectTool,
  toolCategories,
  isToolLoading,
  selectedDatabase,
  onSelectDatabase,
  databaseOptions,
  isDatabaseLoading,
}) {
  const userMessageCount = conversation.messages.filter((m) => m.role === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);
  const isLoading = conversation.status === 'loading';

  return (
    <div className="flex h-full min-h-[calc(100vh-4rem)] flex-col">
      <div className="flex-1 overflow-hidden">
        <div className="mx-auto h-full w-full max-w-3xl">
          <Thread
            empty={
              <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
                Send a message to start the conversation.
              </div>
            }
          />
          {isLoading && (
            <div className="flex justify-start px-4 pb-4">
              <div className="max-w-[85%]">
                <div className="rounded-2xl border border-border/60 bg-card px-4 py-3 text-sm text-muted-foreground dark:border-zinc-800">
                  <span className="shimmer-text font-medium">{loadingMessage}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 border-t bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto w-full max-w-3xl">
          <Composer placeholder="Type your next message...">
            <div className="flex flex-1 flex-nowrap items-center gap-3 overflow-x-auto">
              <ModelSelector
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
                modelSections={modelSections}
                isLoading={isModelLoading}
              />
              <DatabaseSelector
                selectedDatabase={selectedDatabase}
                onSelectDatabase={onSelectDatabase}
                options={databaseOptions}
                isLoading={isDatabaseLoading}
              />
              <ToolSelector
                selectedTool={selectedTool}
                onSelectTool={onSelectTool}
                categories={toolCategories}
                isLoading={isToolLoading}
              />
            </div>
          </Composer>
        </div>
      </div>
    </div>
  );
}

ChatView.propTypes = {
  conversation: conversationPropType.isRequired,
  selectedModel: PropTypes.string.isRequired,
  onSelectModel: PropTypes.func.isRequired,
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isModelLoading: PropTypes.bool.isRequired,
  selectedTool: PropTypes.string.isRequired,
  onSelectTool: PropTypes.func.isRequired,
  toolCategories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isToolLoading: PropTypes.bool.isRequired,
  selectedDatabase: PropTypes.string.isRequired,
  onSelectDatabase: PropTypes.func.isRequired,
  databaseOptions: PropTypes.arrayOf(databaseOptionPropType).isRequired,
  isDatabaseLoading: PropTypes.bool.isRequired,
};

export default ChatView;
