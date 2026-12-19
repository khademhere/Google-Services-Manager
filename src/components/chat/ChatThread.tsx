import React from 'react';
import type { ChatMessage, ManagerActionCard } from '../../types/chat';
import type { GoogleServiceId } from '../../types/workspace';
import type { PendingConfirmationRequest } from './ActionConfirmationModal';
import { ChatMessageItem } from './ChatMessageItem';

interface ChatThreadProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onRegenerate: (messageId: string) => void;
  onRequestConfirmation?: (req: PendingConfirmationRequest) => void;
  onRecordActivity?: (entry: {
    serviceId: GoogleServiceId;
    actionLabel: string;
    status: 'completed' | 'draft' | 'paused' | 'error';
    detail: string;
    url?: string;
  }) => void;
  renderActionCard?: (card: ManagerActionCard) => React.ReactNode;
}

export const ChatThread: React.FC<ChatThreadProps> = ({
  messages,
  isStreaming,
  onRegenerate,
  onRequestConfirmation,
  onRecordActivity,
  renderActionCard,
}) => {
  // Find latest assistant message index so Regenerate stays attached cleanly to the newest reply
  let latestAssistantIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'assistant') {
      latestAssistantIndex = i;
      break;
    }
  }

  return (
    <section
      aria-label="Manager conversation thread"
      aria-live="polite"
      className="flex flex-col gap-6 pb-4 pt-2 sm:gap-7"
    >
      {messages.map((message, index) => (
        <ChatMessageItem
          key={message.id}
          message={message}
          isLatestAssistant={index === latestAssistantIndex}
          isAnyStreaming={isStreaming}
          onRegenerate={onRegenerate}
          onRequestConfirmation={onRequestConfirmation}
          onRecordActivity={onRecordActivity}
          renderActionCard={renderActionCard}
        />
      ))}
    </section>
  );
};
