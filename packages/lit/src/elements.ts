import { DsAvatar } from './avatar/ds-avatar';
import { DsButton } from './button/ds-button';
import { DsCard } from './card/ds-card';
import { DsChatComposer } from './chat/ds-chat-composer';
import { DsChatHeader } from './chat/ds-chat-header';
import { DsChatLauncher } from './chat/ds-chat-launcher';
import { DsMessageBubble } from './chat/ds-message-bubble';
import { DsMessageList } from './chat/ds-message-list';
import { DsQuickReplies } from './chat/ds-quick-replies';
import { DsTypingIndicator } from './chat/ds-typing-indicator';
import { DsIconButton } from './icon-button/ds-icon-button';
import { DsInput } from './input/ds-input';
import { DsTextarea } from './textarea/ds-textarea';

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
