import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Send,
  Loader2,
  Eye,
  MessageSquare,
  X,
  Paperclip,
  FileText,
  AlertCircle,
  History,
  Plus,
  Check,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { toast } from 'sonner';
import 'highlight.js/styles/github-dark.css';

import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { SidebarContent, SidebarFooter } from '@/components/ui/sidebar';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { AgentIcon } from '@/components/agent-icon';
import AdaptiveCardHost from '@/components/chat/adaptive-card-host';
import FileMessageBubble from '@/components/chat/FileMessageBubble';
import { parseAdaptiveCardPayload } from '@/utils/adaptive-cards';
import { getLoadingMessage } from '@/utils/chat-loading';
import {
  setCurrentQuery,
  sendAgentMessage,
  addAgentMessage,
  resetChat,
  setAgentConversationHistory,
  updateFileUploadProgress,
} from '@/redux/slices/chatSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import DocumentViewer from '@/components/document/DocumentViewer';
import { createDocumentRegistry } from '@/config/document-actions-config';
import {
  handleAdaptiveCardAction as executeDocumentAction,
  extractActionMetadata,
} from '@/utils/document-actions';
import FileUploadPreview from '@/components/file-upload-preview';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { useAgentSidebar } from '@/components/app-layout';
import { validateFile } from '@/utils';
import { ALLOWED_FILE_TYPES, ALLOWED_FILE_EXTENSIONS, DEV_ENV } from '@/constants';
import { getConversationHistory, getConversationDetail } from '@/services/apiService';

export function AgentChatSidebar({
  agent,
  onClose,
  isExpanded = false,
  onToggleExpand = () => {},
  style,
  ...props
}) {
  const dispatch = useAppDispatch();
  const sidebarRef = useRef(null);
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  const messages = chatState?.messages ?? [];
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const footerRef = useRef(null);
  const textareaRef = useRef(null);
  const INITIAL_FOOTER_HEIGHT = 150;
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const [previewData, setPreviewData] = useState(null);
  const [downloadingMessageId, setDownloadingMessageId] = useState(null);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadError, setUploadError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState({
    items: [],
    isLoading: false,
    error: null,
  });
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const dragCounterRef = useRef(0); // Track drag enter/leave for nested elements
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);
  const activeConversationLabel = useMemo(() => {
    if (!conversationId) return null;
    const matchedHistory = conversationHistory.items.find((item) => item.id === conversationId);
    if (matchedHistory?.text) {
      return matchedHistory.text;
    }
    const idLabel = String(conversationId);
    return `Conversation ${idLabel.slice(0, 6)}...`;
  }, [conversationId, conversationHistory.items]);

  // Get left sidebar controls from context
  const { leftSidebarOpen, setLeftSidebarOpen } = useAgentSidebar();

  // Create document action registry with callbacks
  const documentRegistry = useMemo(
    () =>
      createDocumentRegistry({
        onPreview: (actionData) => {
          // Extract from normalized structure
          const originalFile = actionData.originalFile;

          // Extract actual document data from parsedData
          const documentData = actionData.parsedData?.data;

          // Extract type and template from parsedData.metadata
          const metadata = actionData.parsedData?.metadata || {};
          const documentType = metadata.type || 'resume';
          const documentTemplate = metadata.template || 'professional';

          // Show preview in right panel - show converted document by default
          setPreviewData({
            originalFile,
            convertedData: documentData,
            showOriginal: false,
            documentType,
            documentTemplate,
          });
          const isMobile = window.innerWidth < 1024;
          if (isMobile) {
            setShowMobilePreview(true);
          } else {
            if (!isExpanded) {
              onToggleExpand?.();
            }
            setLeftSidebarOpen(false);
          }
        },
        setIsDownloading: (isDownloading, messageId) => {
          setDownloadingMessageId(isDownloading ? messageId : null);
        },
      }),
    [isExpanded, onToggleExpand, setLeftSidebarOpen]
  );

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      // Collapse the left sidebar when document preview is shown
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  useEffect(() => {
    setHistoryLoadingId(null);
    setHistoryError(null);
  }, [agent?.id, authenticatedUserId]);

  const normalizeConversationMessages = useCallback((conversationData) => {
    if (!conversationData || !Array.isArray(conversationData.messages)) {
      return [];
    }

    const normalized = [...conversationData.messages]
      .sort((a, b) => {
        if (typeof a.sequence === 'number' && typeof b.sequence === 'number') {
          return a.sequence - b.sequence;
        }
        const aTime = new Date(a?.created_at ?? 0).getTime();
        const bTime = new Date(b?.created_at ?? 0).getTime();
        return aTime - bTime;
      })
      .flatMap((messageItem) => {
        const isAssistant = messageItem.role === 'assistant';
        const rawContent = isAssistant
          ? (messageItem.content ?? '')
          : (messageItem.message ?? messageItem.content ?? '');
        const contentPieces = Array.isArray(rawContent) ? rawContent : [rawContent];

        return contentPieces
          .map((contentPiece, index) => {
            let text = contentPiece;

            if (typeof text === 'object' && text !== null) {
              try {
                text = JSON.stringify(text);
              } catch (error) {
                console.error('Failed to stringify conversation message content', error);
                text = '';
              }
            } else if (typeof text !== 'string') {
              text = text == null ? '' : String(text);
            }

            if (!text) {
              return null;
            }

            return {
              id:
                (contentPieces.length === 1
                  ? messageItem.id
                  : `${messageItem.id || conversationData.id}-${index}`) ||
                `${conversationData.id}-${messageItem.sequence ?? messageItem.created_at ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              sender: isAssistant ? 'agent' : 'user',
              data: text,
              model: messageItem.metadata?.model,
              error: false,
            };
          })
          .filter(Boolean);
      });

    return normalized;
  }, []);

  // Fetch top conversation history for selected agent
  useEffect(() => {
    let isMounted = true;

    const fetchHistory = async () => {
      if (!agent?.id) {
        if (isMounted) {
          setConversationHistory({ items: [], isLoading: false, error: null });
        }
        return;
      }

      setConversationHistory({ items: [], isLoading: true, error: null });

      try {
        const response = await getConversationHistory();
        if (!isMounted) return;
        const payload = response?.data ?? response;
        const conversationsData = Array.isArray(payload?.conversations)
          ? payload.conversations
          : Array.isArray(payload)
            ? payload
            : [];

        const sorted = conversationsData
          .filter((conversation) => {
            const matchesAgent = conversation?.agent_id === agent.id;
            const matchesUser = authenticatedUserId
              ? conversation?.user_id === authenticatedUserId
              : true;
            return matchesAgent && matchesUser;
          })
          .sort((a, b) => {
            const aTime = new Date(a?.updated_at ?? a?.created_at ?? 0).getTime();
            const bTime = new Date(b?.updated_at ?? b?.created_at ?? 0).getTime();
            return bTime - aTime;
          })
          .slice(0, 3)
          .map((conversation) => ({
            id: conversation.id,
            text: conversation.title || 'New Chat',
          }));

        setConversationHistory({ items: sorted, isLoading: false, error: null });
      } catch (error) {
        if (!isMounted) return;
        console.error('Failed to fetch conversation history', error);
        setConversationHistory({
          items: [],
          isLoading: false,
          error: 'Unable to load conversation history.',
        });
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
    };
  }, [agent?.id, authenticatedUserId]);

  const handleAdaptiveCardAction = useCallback(
    async (actionData, messageId) => {
      if (!actionData || !actionData.action) return;

      try {
        // Log the incoming action data for debugging (development only)
        if (DEV_ENV) {
          console.log('Incoming action data:', actionData);
        }
        // Extract and normalize action metadata
        const normalized = extractActionMetadata(actionData);
        if (DEV_ENV) {
          console.log('Normalized action data:', normalized);
        }

        // Handle the action using the generic registry
        await executeDocumentAction(normalized, documentRegistry, messageId);
      } catch (error) {
        console.error('Failed to handle document action:', error);

        // Optionally dispatch error message to chat
        dispatch(
          addAgentMessage({
            agentId: agent.id,
            response: {
              content: `Failed to ${actionData.action} document. Please try again.`,
              model: 'error',
            },
          })
        );
      }
    },
    [documentRegistry, dispatch, agent.id]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      // Revoke blob URLs from messages - runs only once on unmount, not on every messages change
      messages.forEach((msg) => {
        if (msg.fileAttachments && Array.isArray(msg.fileAttachments)) {
          msg.fileAttachments.forEach((attachment) => {
            if (attachment?.preview && attachment.preview.startsWith('blob:')) {
              URL.revokeObjectURL(attachment.preview);
            }
          });
        }
      });

      // Revoke blob URLs from selectedFiles preview (in case user navigates away before sending)
      selectedFiles.forEach((fileObj) => {
        if (fileObj.preview) {
          URL.revokeObjectURL(fileObj.preview);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty dependency array - only run on unmount

  useLayoutEffect(() => {
    function updateHeights() {
      const sidebarEl = sidebarRef.current;
      const fallbackEl = messagesContainerRef.current;
      const sourceEl = sidebarEl ?? fallbackEl;
      if (!sourceEl) return;
      const h = sourceEl.clientHeight || 0;
      const max = Math.max(INITIAL_FOOTER_HEIGHT, Math.floor(h * 0.5));
      setMaxFooterHeight(max);
      setFooterHeight((prev) => Math.min(prev, max));
    }

    updateHeights();
    window.addEventListener('resize', updateHeights);
    return () => window.removeEventListener('resize', updateHeights);
  }, [messages.length, isExpanded]);

  const startResize = () => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (event) => {
      const y = event.clientY ?? (event.touches && event.touches[0]?.clientY);
      if (typeof y !== 'number') return;
      const rect = sidebarEl.getBoundingClientRect();
      const newHeight = Math.round(rect.bottom - y);
      const clamped = Math.max(INITIAL_FOOTER_HEIGHT, Math.min(newHeight, maxFooterHeight));
      setFooterHeight(clamped);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
  };

  const handleMouseDown = (event) => {
    event.preventDefault();
    startResize(event.clientY);
  };

  const handleTouchStart = (event) => {
    startResize(event.touches?.[0]?.clientY);
  };

  const handleValidationError = (errorMessage) => {
    setUploadError(errorMessage);
  };

  // Drag and drop handlers
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    if (isSending) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Clear any previous upload errors
    setUploadError(null);

    const validFiles = [];
    const errors = [];

    // Calculate current total size of already selected files
    const currentTotalSize = selectedFiles.reduce((sum, fileObj) => sum + fileObj.file.size, 0);

    // Calculate total size of new files
    const newFilesSize = files.reduce((sum, file) => sum + file.size, 0);

    // Check if combined total exceeds 5MB
    const totalSize = currentTotalSize + newFilesSize;
    const maxTotalSize = 5 * 1024 * 1024; // 5MB in bytes

    if (totalSize > maxTotalSize) {
      const totalMB = (totalSize / (1024 * 1024)).toFixed(2);
      setUploadError(
        `Total file size (${totalMB} MB) exceeds the 5 MB limit. Please remove some files or select smaller files.`
      );
      return;
    }

    // Validate each file for type and individual constraints
    files.forEach((file) => {
      const error = validateFile(file, {
        maxSizeMB: 5, // Individual file still can't exceed 5MB
        allowedMimeTypes: ALLOWED_FILE_TYPES,
        acceptedExtensions: ALLOWED_FILE_EXTENSIONS,
      });
      if (error) {
        errors.push(`${file.name}: ${error}`);
      } else {
        // Create blob URL for image preview
        const preview = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null;
        validFiles.push({
          file,
          preview,
          id: `${Date.now()}-${Math.random()}`,
          uploadProgress: 0,
          uploadStatus: 'idle',
        });
      }
    });

    if (errors.length > 0) {
      setUploadError(errors.join('; '));
    }

    // Add valid files to existing selection
    if (validFiles.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validFiles]);
    }
  };

  if (!agent) {
    return null;
  }

  const agentName = agent.name || 'Untitled agent';
  const quickPrompts = Array.isArray(agent?.quick_prompts) ? agent.quick_prompts : [];
  const avatar = getAgentAvatar(agent);
  const isSending = status === 'loading';

  const handleSend = () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    if (!trimmed && selectedFiles.length === 0) return;

    if (selectedFiles.length > 0) {
      handleSendWithFile();
      return;
    }

    dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
    dispatch(
      sendAgentMessage({
        agentId: agent.id,
        message: trimmed,
        agent,
        conversationId,
      })
    );
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const handleQuickPromptClick = (promptText) => {
    dispatch(setCurrentQuery({ agentId: agent.id, query: promptText }));
  };

  const handleHistorySelect = async (historyItem) => {
    if (!agent || !historyItem?.id) {
      return;
    }
    setHistoryError(null);
    setHistoryLoadingId(historyItem.id);

    try {
      const response = await getConversationDetail(historyItem.id);
      const conversationData = response?.data ?? response;
      const isAgentMatch = conversationData?.agent_id === agent.id;
      const isUserMatch = authenticatedUserId
        ? conversationData?.user_id === authenticatedUserId
        : true;
      if (!conversationData || !isAgentMatch || !isUserMatch) {
        throw new Error('Conversation not available for this agent.');
      }
      const normalizedMessages = normalizeConversationMessages(conversationData);
      dispatch(
        setAgentConversationHistory({
          agentId: agent.id,
          messages: normalizedMessages,
          conversationId: conversationData.id,
        })
      );
      setIsHistoryOpen(false);
      textareaRef.current?.focus();
    } catch (error) {
      console.error('Failed to load conversation history', error);
      setHistoryError('Unable to load conversation. Please try again.');
    } finally {
      setHistoryLoadingId(null);
    }
  };

  const handleNewConversation = () => {
    if (!agent) {
      return;
    }
    dispatch(resetChat({ agentId: agent.id }));
    // Clean up blob URLs
    selectedFiles.forEach((fileObj) => {
      if (fileObj.preview) {
        URL.revokeObjectURL(fileObj.preview);
      }
    });
    setSelectedFiles([]);
    setPreviewData(null);
    setUploadError(null);
    setIsHistoryOpen(false);
    setShowMobilePreview(false);
    textareaRef.current?.focus();
  };

  const handleFileSelect = (file) => {
    // Clear any previous upload errors
    setUploadError(null);

    // Calculate current total size of already selected files
    const currentTotalSize = selectedFiles.reduce((sum, fileObj) => sum + fileObj.file.size, 0);

    // Check if adding this file would exceed 5MB total
    const totalSize = currentTotalSize + file.size;
    const maxTotalSize = 5 * 1024 * 1024; // 5MB in bytes

    if (totalSize > maxTotalSize) {
      const totalMB = (totalSize / (1024 * 1024)).toFixed(2);
      setUploadError(
        `Total file size (${totalMB} MB) exceeds the 5 MB limit. Please remove some files before adding more.`
      );
      return;
    }

    // Create blob URL for image preview
    const preview = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null;

    // Add file to array with unique ID and progress tracking
    const fileObj = {
      file,
      preview,
      id: `${Date.now()}-${Math.random()}`,
      uploadProgress: 0,
      uploadStatus: 'idle', // 'idle' | 'uploading' | 'completed' | 'error'
    };
    setSelectedFiles((prev) => [...prev, fileObj]);
  };

  const handleFileRemove = (fileId) => {
    setSelectedFiles((prev) => {
      const fileToRemove = prev.find((f) => f.id === fileId);
      if (fileToRemove?.preview) {
        URL.revokeObjectURL(fileToRemove.preview);
      }
      return prev.filter((f) => f.id !== fileId);
    });
  };

  const handleSendWithFile = async () => {
    if (selectedFiles.length > 0) {
      setIsUploading(true);
      const userMessage = message.trim();

      // Clear the input
      dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));

      // Extract File objects from selectedFiles
      const filesToSend = selectedFiles.map((fileObj) => fileObj.file);

      /**
       * LAZY LOADING OPTIMIZATION:
       * Store File object references instead of base64-encoded data to reduce memory usage.
       * - File references are lightweight (just metadata + pointer to file data)
       * - Base64 encoding increases size by ~33% and keeps data in memory
       * - Files are converted to base64 only when preview is requested (on-demand)
       * - Significantly reduces memory footprint, especially with large files or multiple attachments
       */
      const fileAttachmentsInfo = selectedFiles.map((f) => ({
        name: f.file.name,
        size: f.file.size,
        type: f.file.type,
        fileRef: f.file, // Store File object reference for lazy loading
        preview: f.preview, // Keep preview URL for images
        uploadProgress: 0,
        uploadStatus: 'uploading',
      }));

      // Clean up blob URLs and clear selected files immediately
      selectedFiles.forEach((fileObj) => {
        if (fileObj.preview) {
          URL.revokeObjectURL(fileObj.preview);
        }
      });
      setSelectedFiles([]);

      // Create progress callback for individual files based on their sizes
      const createProgressCallback = (fileSizes) => {
        // Calculate cumulative byte ranges for each file
        const fileRanges = [];
        let cumulativeBytes = 0;
        fileSizes.forEach((size) => {
          fileRanges.push({
            start: cumulativeBytes,
            end: cumulativeBytes + size,
            size: size,
          });
          cumulativeBytes += size;
        });

        return (progressEvent) => {
          if (progressEvent.total) {
            const totalUploaded = progressEvent.loaded;

            // Calculate progress for each file based on uploaded bytes
            const updatedAttachments = fileAttachmentsInfo.map((f, idx) => {
              const range = fileRanges[idx];
              let fileProgress = 0;

              if (totalUploaded >= range.end) {
                // File completely uploaded
                fileProgress = 100;
              } else if (totalUploaded > range.start) {
                // File partially uploaded
                const bytesUploaded = totalUploaded - range.start;
                fileProgress = Math.round((bytesUploaded / range.size) * 100);
              } else {
                // File not yet started
                fileProgress = 0;
              }

              return {
                ...f,
                uploadProgress: fileProgress,
                uploadStatus:
                  fileProgress === 100 ? 'completed' : fileProgress > 0 ? 'uploading' : 'idle',
              };
            });

            // Update the last user message with file upload progress
            dispatch(
              updateFileUploadProgress({
                agentId: agent.id,
                fileAttachments: updatedAttachments,
              })
            );
          }
        };
      };

      const fileSizes = filesToSend.map((f) => f.size);
      const onUploadProgress = createProgressCallback(fileSizes);

      try {
        // Send files + message together to sendAgentMessage with progress callback
        await dispatch(
          sendAgentMessage({
            agentId: agent.id,
            message: userMessage,
            agent,
            files: filesToSend,
            fileAttachments: fileAttachmentsInfo,
            conversationId,
            onUploadProgress,
          })
        ).unwrap();

        // All files completed - update with final status
        const completedAttachments = fileAttachmentsInfo.map((f) => ({
          ...f,
          uploadProgress: 100,
          uploadStatus: 'completed',
        }));

        dispatch(
          updateFileUploadProgress({
            agentId: agent.id,
            fileAttachments: completedAttachments,
          })
        );

        setIsUploading(false);
      } catch (error) {
        console.error('File upload failed:', error);

        // Update message with error status
        const errorAttachments = fileAttachmentsInfo.map((f) => ({
          ...f,
          uploadProgress: 0,
          uploadStatus: 'error',
        }));

        dispatch(
          updateFileUploadProgress({
            agentId: agent.id,
            fileAttachments: errorAttachments,
          })
        );

        const errorMessage =
          (error && typeof error === 'object' && 'message' in error && error.message) ||
          (typeof error === 'string' ? error : null);

        setUploadError(
          errorMessage || 'Upload failed. Please check your connection and try again.'
        );
        setIsUploading(false);
      }
    }
  };

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);
  const shouldShowPreviewPanel = isExpanded && previewData;

  const headerContent = (
    <>
      {shouldShowPreviewPanel && (
        <SidebarCollapseToggle
          customState={leftSidebarOpen ? 'expanded' : 'collapsed'}
          onCustomToggle={() => setLeftSidebarOpen((prev) => !prev)}
        />
      )}
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium uppercase text-muted-foreground">Selected Agent</span>
        <span className="text-sm font-semibold text-foreground max-w-[180px] truncate">
          {agentName}
        </span>
      </div>
    </>
  );

  const headerActions =
    !isExpanded && isPreviewEnabled ? (
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => onToggleExpand?.()}
        aria-label="Show preview"
        className="gap-2"
      >
        <Eye className="h-4 w-4" />
      </Button>
    ) : null;

  const contentContainerClasses = cn(
    'flex flex-1 flex-col gap-4 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0 lg:flex-none lg:w-auto' : undefined
  );
  const contentWrapperClasses = cn(
    'flex flex-1 min-h-0 overflow-hidden',
    shouldShowPreviewPanel ? 'flex-row gap-0' : 'flex-col'
  );
  const chatSectionClasses = cn(
    'flex flex-col overflow-hidden',
    shouldShowPreviewPanel ? 'flex-1 min-w-0' : 'flex-1'
  );
  const sidebarContentClasses = cn(
    'flex-1 min-h-0 overflow-y-auto px-4 py-4',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsOuterClasses = cn(
    'px-4 py-3 lg:border-sidebar-border',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsInnerClasses = cn(
    'space-y-2 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const footerClasses = cn(
    'border-t border-b border-l border-r border-border/60 rounded-lg lg:border-sidebar-border m-2',
    isExpanded ? 'lg:px-8' : undefined
  );
  const footerInnerClasses = cn(
    'relative flex items-stretch gap-2 mx-auto w-full max-w-5xl h-full',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const previewSectionClasses = cn(
    'flex min-h-0 flex-col overflow-y-auto border-l border-border/60',
    'flex-[3]'
  );
  const previewPanelClasses = cn('flex flex-1 flex-col h-full bg-background');

  return (
    <SidebarRight
      containerRef={sidebarRef}
      isExpanded={isExpanded}
      onClose={onClose}
      onToggleExpand={onToggleExpand}
      headerContent={headerContent}
      headerActions={headerActions}
      style={style}
      {...props}
    >
      <div className={contentWrapperClasses}>
        <div className={chatSectionClasses}>
          <SidebarContent className={sidebarContentClasses}>
            <div ref={messagesContainerRef} className={contentContainerClasses}>
              {messages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <MessageSquare
                    className="h-10 w-10 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium">Start a conversation with {agentName}</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isAgentMessage = msg.sender === 'agent';
                  const adaptiveCardPayload = isAgentMessage
                    ? parseAdaptiveCardPayload(msg.data)
                    : null;
                  const hasAdaptiveCard = isAgentMessage && !msg.error && adaptiveCardPayload;
                  const isError = isAgentMessage && msg.error;
                  const messageAlignment = isAgentMessage ? 'justify-start' : 'justify-end';
                  const hasFileAttachments =
                    !isAgentMessage && msg.fileAttachments && msg.fileAttachments.length > 0;
                  const wrapperClass = cn(
                    'max-w-[85%] text-sm',
                    isAgentMessage
                      ? isError
                        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
                        : 'text-foreground'
                      : hasFileAttachments
                        ? 'rounded-lg bg-muted p-3 text-foreground' // Unified background for file + text
                        : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'
                  );

                  return (
                    <div key={msg.id} className={cn('flex w-full', messageAlignment)}>
                      <div className={wrapperClass}>
                        {isAgentMessage ? (
                          hasAdaptiveCard ? (
                            <AdaptiveCardHost
                              payload={adaptiveCardPayload}
                              onAction={(actionData) =>
                                handleAdaptiveCardAction(actionData, msg.id)
                              }
                              isLoading={downloadingMessageId === msg.id}
                              loadingAction="download"
                            />
                          ) : isError ? (
                            <span>{msg.data}</span>
                          ) : (
                            <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
                              <ReactMarkdown
                                className="prose max-w-none text-sm dark:prose-invert"
                                remarkPlugins={[remarkGfm]}
                                rehypePlugins={[rehypeHighlight]}
                              >
                                {msg.data}
                              </ReactMarkdown>
                            </div>
                          )
                        ) : msg.fileAttachments && msg.fileAttachments.length > 0 ? (
                          <div className="flex flex-col gap-2">
                            {msg.fileAttachments.map((fileAttachment, index) => (
                              <FileMessageBubble
                                key={`${msg.id}-file-${index}`}
                                fileAttachment={fileAttachment}
                                onClick={async () => {
                                  // Preview uploaded document - lazy load base64 data
                                  if (fileAttachment.fileRef || fileAttachment.data) {
                                    let fileData = fileAttachment.data;

                                    // Lazy load: convert File reference to base64 only when needed
                                    if (!fileData && fileAttachment.fileRef) {
                                      try {
                                        const reader = new FileReader();
                                        fileData = await new Promise((resolve, reject) => {
                                          reader.onload = () => resolve(reader.result);
                                          reader.onerror = (event) => {
                                            if (DEV_ENV) {
                                              console.error('Failed to read file with FileReader', {
                                                fileName: fileAttachment.name,
                                                fileType: fileAttachment.type,
                                                error: event && event.target && event.target.error,
                                              });
                                            }
                                            reject(event);
                                          };
                                          reader.readAsDataURL(fileAttachment.fileRef);
                                        });
                                      } catch (error) {
                                        // Show user-friendly error message
                                        toast.error(
                                          `Failed to load preview for "${fileAttachment.name}". The file may be corrupted or inaccessible.`,
                                          {
                                            description:
                                              'Try re-uploading the file or contact support if the issue persists.',
                                          }
                                        );
                                        return;
                                      }
                                    }

                                    setPreviewData({
                                      originalFile: {
                                        name: fileAttachment.name,
                                        type: fileAttachment.type,
                                        data: fileData,
                                        size: fileAttachment.size,
                                      },
                                      convertedData: null,
                                      showOriginal: true,
                                    });
                                    const isMobile = window.innerWidth < 1024;
                                    if (isMobile) {
                                      setShowMobilePreview(true);
                                    } else {
                                      if (!isExpanded) {
                                        onToggleExpand?.();
                                      }
                                      setLeftSidebarOpen(false);
                                    }
                                  }
                                }}
                              />
                            ))}
                            {typeof msg.data === 'string' && msg.data.trim() && (
                              <div className="break-anywhere whitespace-pre-line">{msg.data}</div>
                            )}
                          </div>
                        ) : (
                          <div className="break-anywhere whitespace-pre-line">{msg.data}</div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              {status === 'loading' && (
                <div className="flex w-full justify-start">
                  <div className="max-w-[85%]">
                    <div className="rounded-2xl border border-border/60 bg-card px-4 py-3 text-sm text-muted-foreground dark:border-zinc-800">
                      <span className="shimmer-text font-medium">{loadingMessage}</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </SidebarContent>

          {quickPrompts.length > 0 && (
            <div className={quickPromptsOuterClasses}>
              <div className={quickPromptsInnerClasses}>
                <div className="flex flex-wrap gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={`${agent.id}-${prompt.label}`}
                      onClick={() => handleQuickPromptClick(prompt.prompt)}
                      className="rounded-full border border-gray-500 px-3 py-1 text-xs text-muted-foreground"
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div
            role="separator"
            aria-orientation="vertical"
            className="-mb-1 cursor-row-resize h-2 w-full bg-transparent"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          />
          {/* Upload error message */}
          {uploadError && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3">
                  <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
                  <p className="flex-1 text-sm text-destructive">{uploadError}</p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 flex-shrink-0"
                    onClick={() => setUploadError(null)}
                    aria-label="Dismiss error"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* File preview - positioned above footer */}
          {selectedFiles.length > 0 && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        selectedFiles.forEach((fileObj) => {
                          if (fileObj.preview) {
                            URL.revokeObjectURL(fileObj.preview);
                          }
                        });
                        setSelectedFiles([]);
                      }}
                      className="h-6 text-xs"
                    >
                      Clear all
                    </Button>
                  </div>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {selectedFiles.map((fileObj) => (
                      <div
                        key={fileObj.id}
                        className="flex flex-col gap-1 rounded-lg border border-border bg-card p-2"
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
                            {fileObj.file.type?.startsWith('image/') && fileObj.preview ? (
                              <img
                                src={fileObj.preview}
                                alt={fileObj.file.name}
                                className="h-full w-full rounded object-cover"
                              />
                            ) : (
                              <FileText className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              {fileObj.uploadStatus === 'uploading' && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                              )}
                              {fileObj.uploadStatus === 'completed' && (
                                <Check className="h-3.5 w-3.5 text-green-500" />
                              )}
                              {fileObj.uploadStatus === 'error' && (
                                <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                              )}
                              <p className="text-sm font-medium truncate">{fileObj.file.name}</p>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {(fileObj.file.size / 1024).toFixed(1)} KB
                              {fileObj.uploadStatus === 'uploading' &&
                                ` • ${fileObj.uploadProgress}%`}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 flex-shrink-0"
                            onClick={() => handleFileRemove(fileObj.id)}
                            aria-label="Remove file"
                            disabled={fileObj.uploadStatus === 'uploading'}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
          <SidebarFooter
            ref={footerRef}
            className={footerClasses}
            style={{ height: footerHeight, position: 'relative' }}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className={footerInnerClasses}>
              <div className="absolute bottom-2 left-2 flex flex-wrap items-center gap-1 pr-4">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleNewConversation}
                  aria-label="Start new conversation"
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
                  <PopoverTrigger asChild>
                    <Button size="icon" variant="ghost" aria-label="Show history">
                      <History className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    side="top"
                    className="w-64 p-3"
                    aria-label="Recent chat history"
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">
                        Recent Topics
                      </p>
                      {conversationHistory.isLoading ? (
                        <p className="text-sm text-muted-foreground">Loading history...</p>
                      ) : conversationHistory.error ? (
                        <p className="text-sm text-destructive">{conversationHistory.error}</p>
                      ) : conversationHistory.items.length > 0 ? (
                        <div className="space-y-1">
                          {conversationHistory.items.map((historyItem, index) => (
                            <button
                              key={`${historyItem.id ?? 'history'}-${index}`}
                              type="button"
                              onClick={() => handleHistorySelect(historyItem)}
                              disabled={historyLoadingId === historyItem.id}
                              className="flex w-full items-center justify-between rounded-md border border-transparent p-2 text-left text-sm transition hover:border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <span className="line-clamp-2">{historyItem.text}</span>
                              {historyLoadingId === historyItem.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No history yet.</p>
                      )}
                      {historyError ? (
                        <p className="text-xs text-destructive">{historyError}</p>
                      ) : null}
                    </div>
                  </PopoverContent>
                </Popover>
                {conversationId && (
                  <span
                    className="mt-1 inline-flex max-w-[12rem] items-center truncate rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground"
                    title={activeConversationLabel || conversationId}
                  >
                    Continuing: {activeConversationLabel}
                  </span>
                )}
              </div>
              <FileUploadPreview
                onFileSelect={handleFileSelect}
                onFileRemove={handleFileRemove}
                onValidationError={handleValidationError}
                disabled={isSending}
                hidePreview={true}
              >
                {({ onClick, disabled }) => (
                  <Button
                    onClick={onClick}
                    disabled={disabled || isSending}
                    size="icon"
                    variant="ghost"
                    className="absolute bottom-2 right-12 h-8 w-8"
                    aria-label="Attach file"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                )}
              </FileUploadPreview>
              <Textarea
                ref={textareaRef}
                value={message}
                onChange={(event) =>
                  dispatch(setCurrentQuery({ agentId: agent.id, query: event.target.value }))
                }
                onKeyDown={handleKeyDown}
                placeholder={`Message ${agentName}...`}
                className={cn(
                  'min-h-0 pl-3 pr-3 pb-12 border-0 overflow-auto resize-none max-h-[6rem] focus-visible:ring-0',
                  footerHeight > INITIAL_FOOTER_HEIGHT ? 'h-full flex-1' : 'h-auto'
                )}
                rows={4}
              />
              <Button
                onClick={handleSend}
                disabled={
                  (!message.trim() && selectedFiles.length === 0) || isSending || isUploading
                }
                size="icon"
                className="absolute bottom-2 right-2 h-8 w-8"
                aria-label="Send message"
              >
                {isSending || isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Drag and drop overlay */}
            {isDragging && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-2 text-primary">
                  <Paperclip className="h-8 w-8" />
                  <p className="text-sm font-medium">Drop files here</p>
                </div>
              </div>
            )}
          </SidebarFooter>
        </div>

        {shouldShowPreviewPanel ? (
          <div className={previewSectionClasses}>
            <div className={previewPanelClasses}>
              {/* Header with close button */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h2 className="text-lg font-semibold">
                  {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setPreviewData(null);
                    setLeftSidebarOpen(true);
                  }}
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
              {/* Document Viewer */}
              <div className="flex-1 overflow-hidden">
                <DocumentViewer
                  file={previewData?.originalFile}
                  convertedData={previewData?.convertedData}
                  showOriginal={previewData?.showOriginal}
                  documentType={previewData?.documentType}
                  documentTemplate={previewData?.documentTemplate}
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Mobile Preview Overlay */}
      {showMobilePreview && previewData && (
        <div className="fixed inset-0 z-50 bg-background lg:hidden">
          <div className="flex h-full flex-col">
            {/* Header with close button */}
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <h2 className="text-lg font-semibold">
                {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowMobilePreview(false)}
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {/* Preview content */}
            <div className="flex-1 overflow-hidden">
              <DocumentViewer
                file={previewData?.originalFile}
                convertedData={previewData?.convertedData}
                showOriginal={previewData?.showOriginal}
                documentType={previewData?.documentType}
                documentTemplate={previewData?.documentTemplate}
              />
            </div>
          </div>
        </div>
      )}
    </SidebarRight>
  );
}

AgentChatSidebar.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string,
    quick_prompts: PropTypes.array,
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  style: PropTypes.object,
};

export default AgentChatSidebar;
