import { DsAvatar } from './avatar/ds-avatar.ts';
import { DsButton } from './button/ds-button.ts';
import { DsCard } from './card/ds-card.ts';
import { DsChatComposer } from './chat/ds-chat-composer.ts';
import { DsChatHeader } from './chat/ds-chat-header.ts';
import { DsChatLauncher } from './chat/ds-chat-launcher.ts';
import { DsMessageBubble } from './chat/ds-message-bubble.ts';
import { DsMessageList } from './chat/ds-message-list.ts';
import { DsQuickReplies } from './chat/ds-quick-replies.ts';
import { DsTypingIndicator } from './chat/ds-typing-indicator.ts';
import { DsIconButton } from './icon-button/ds-icon-button.ts';
import { DsInput } from './input/ds-input.ts';
import { DsTextarea } from './textarea/ds-textarea.ts';

/** Public tag names of the library (unversioned; embeds version only their entry tags). */
export const elements = {
  'ds-button': DsButton,
  'ds-icon-button': DsIconButton,
  'ds-input': DsInput,
  'ds-textarea': DsTextarea,
  'ds-card': DsCard,
  'ds-avatar': DsAvatar,
  'ds-chat-launcher': DsChatLauncher,
  'ds-chat-header': DsChatHeader,
  'ds-message-list': DsMessageList,
  'ds-message-bubble': DsMessageBubble,
  'ds-chat-composer': DsChatComposer,
  'ds-typing-indicator': DsTypingIndicator,
  'ds-quick-replies': DsQuickReplies,
} as const satisfies Record<string, CustomElementConstructor>;

declare global {
  interface HTMLElementTagNameMap {
    'ds-button': DsButton;
    'ds-icon-button': DsIconButton;
    'ds-input': DsInput;
    'ds-textarea': DsTextarea;
    'ds-card': DsCard;
    'ds-avatar': DsAvatar;
    'ds-chat-launcher': DsChatLauncher;
    'ds-chat-header': DsChatHeader;
    'ds-message-list': DsMessageList;
    'ds-message-bubble': DsMessageBubble;
    'ds-chat-composer': DsChatComposer;
    'ds-typing-indicator': DsTypingIndicator;
    'ds-quick-replies': DsQuickReplies;
  }
}
