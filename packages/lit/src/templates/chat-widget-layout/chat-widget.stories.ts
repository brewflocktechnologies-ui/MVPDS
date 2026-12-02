import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, LitElement, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { DsChatComposer, ChatFormSchema, CropDetail, MessageDelivery, MessageSender, WidgetCorner } from '../../index.ts';

/**
 * The whole chat widget, assembled from the design system's components the way a chat
 * product would: this story's small demo element holds the state (what the product's
 * store does) and the components only render it and report events. A mock agent
 * answers; there is no network.
 *
 * Flow: greeting → launcher → welcome card → pre-chat form → conversation (typing,
 * delivery ticks, emoji, attach → crop) → header menu → end chat (confirm) → closed →
 * start again. Switch Tenant, Theme and Mode in the toolbar: everything follows the
 * selected design system.
 */

interface Message {
  id: number;
  sender: MessageSender;
  author: string;
  text: string;
  time: string;
  delivery?: MessageDelivery;
  image?: string;
}

type View = 'welcome' | 'prechat' | 'chat' | 'closed';

const prechat: ChatFormSchema = {
  id: 'prechat',
  title: 'Before we start',
  subtitle: 'Tell us a little about you so we can help faster.',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'topic', label: 'Topic', type: 'select', placeholder: 'Choose a topic', options: ['Billing', 'Sales', 'Technical support'] },
  ],
};

const team = [{ name: 'Sarah Chen' }, { name: 'Omar Haddad' }, { name: 'Lea Martin' }];
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A sample picture painted with the current design system's tokens (no network, no colour literals). */
function samplePicture(from: Element): string {
  const token = (name: string) => getComputedStyle(from).getPropertyValue(`--ds-${name}`).trim();
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = token('color-brand-background');
  ctx.fillRect(0, 0, 480, 320);
  ctx.fillStyle = token('color-surface-card');
  ctx.fillRect(40, 40, 400, 240);
  ctx.fillStyle = token('color-status-warning-foreground');
  ctx.beginPath();
  ctx.arc(240, 160, 70, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL('image/png');
}

// No decorators here: Storybook's story indexer parses this file and does not read them.
class StoryChatWidget extends LitElement {
  static override properties = {
    corner: {},
    trigger: {},
    open: { state: true },
    expanded: { state: true },
    greetOpen: { state: true },
    view: { state: true },
    messages: { state: true },
    typing: { state: true },
    unread: { state: true },
    visitor: { state: true },
    menu: { state: true },
    emojiOpen: { state: true },
    confirmOpen: { state: true },
    cropSrc: { state: true },
    sounds: { state: true },
  };

  declare corner: WidgetCorner;
  declare trigger: 'launcher' | 'chatbar';
  declare private open: boolean;
  declare private expanded: boolean;
  declare private greetOpen: boolean;
  declare private view: View;
  declare private messages: Message[];
  declare private typing: boolean;
  declare private unread: number;
  declare private visitor: string;
  declare private menu: '' | 'options' | 'attach';
  declare private emojiOpen: boolean;
  declare private confirmOpen: boolean;
  declare private cropSrc: string;
  declare private sounds: boolean;

  constructor() {
    super();
    this.corner = 'end';
    this.trigger = 'launcher';
    this.open = false;
    this.expanded = false;
    this.greetOpen = true;
    this.view = 'welcome';
    this.messages = [];
    this.typing = false;
    this.unread = 0;
    this.visitor = '';
    this.menu = '';
    this.emojiOpen = false;
    this.confirmOpen = false;
    this.cropSrc = '';
    this.sounds = true;
  }

  #next = 1;

  // Light DOM: the Storybook layout classes apply, as they would to a product's own markup.
  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  #push(message: Omit<Message, 'id' | 'time'>): number {
    const id = this.#next++;
    this.messages = [...this.messages, { ...message, id, time: now() }];
    if (!this.open && message.sender === 'other') this.unread += 1;
    return id;
  }

  #setDelivery(id: number, delivery: MessageDelivery): void {
    this.messages = this.messages.map((m) => (m.id === id ? { ...m, delivery } : m));
  }

  async #agentReply(text: string): Promise<void> {
    await wait(500);
    this.typing = true;
    await wait(1200);
    this.typing = false;
    this.#push({ sender: 'other', author: 'Sarah', text });
  }

  async #send(text: string, image?: string): Promise<void> {
    const id = this.#push({ sender: 'own', author: this.visitor || 'You', text, image, delivery: 'sending' });
    await wait(300);
    this.#setDelivery(id, 'sent');
    await wait(400);
    this.#setDelivery(id, 'delivered');
    await wait(400);
    this.#setDelivery(id, 'read');
    await this.#agentReply(image ? 'Thanks, I can see the picture.' : `Thanks${this.visitor ? `, ${this.visitor}` : ''}! Let me check that for you.`);
  }

  #toggle(open: boolean): void {
    this.open = open;
    this.greetOpen = false;
    if (open) this.unread = 0;
  }

  async #start(values: Record<string, string>): Promise<void> {
    this.visitor = values.name;
    this.view = 'chat';
    this.#push({ sender: 'system', author: '', text: 'Sarah joined the chat' });
    await this.#agentReply(`Hi ${values.name}! How can I help${values.topic ? ` with ${values.topic.toLowerCase()}` : ''}?`);
  }

  #onMenuSelect(value: string): void {
    this.menu = '';
    if (value === 'transcript') this.#push({ sender: 'system', author: '', text: 'Transcript downloaded' });
    else if (value === 'sounds') this.sounds = !this.sounds;
    else if (value === 'end') this.confirmOpen = true;
    else if (value === 'image' || value === 'screenshot') this.cropSrc = samplePicture(this);
  }

  #restart(): void {
    this.messages = [];
    this.visitor = '';
    this.view = 'welcome';
  }

  #renderTrigger(): TemplateResult {
    if (this.trigger === 'chatbar') {
      return html`<ds-chatbar slot="trigger" ?open=${this.open} unread=${this.unread}
        @ds-open-change=${(e: CustomEvent<{ open: boolean }>) => this.#toggle(e.detail.open)}>Questions? Chat with us</ds-chatbar>`;
    }
    return html`<ds-chat-launcher slot="trigger" label="Chat with Acme" hint="Chat with us" ?open=${this.open} unread=${this.unread}
      @ds-open-change=${(e: CustomEvent<{ open: boolean }>) => this.#toggle(e.detail.open)}></ds-chat-launcher>`;
  }

  #renderBody(): TemplateResult {
    switch (this.view) {
      case 'welcome':
        return html`<ds-welcome-card heading="Hi there 👋" description="Ask us anything, or share your feedback."
          reply-time="Typically replies in 5 minutes" avatars-label="Our support team" .avatars=${team}
          @ds-start=${() => (this.view = 'prechat')} @ds-close=${() => this.#toggle(false)}></ds-welcome-card>`;
      case 'prechat':
        return html`<ds-chat-form .schema=${prechat}
          @ds-form-submit=${(e: CustomEvent<{ values: Record<string, string> }>) => this.#start(e.detail.values)}></ds-chat-form>`;
      case 'closed':
        return html`<ds-chat-status state="closed" @ds-start-new=${() => this.#restart()}></ds-chat-status>`;
      default:
        return html`<ds-message-list label="Conversation">
          <ds-consent-banner @ds-dismiss=${(e: Event) => (e.currentTarget as HTMLElement).remove()}
            >By chatting you agree to our <a href="#">terms</a>.</ds-consent-banner
          >
          ${repeat(
            this.messages,
            (m) => m.id,
            (m) => html`<ds-message-bubble sender=${m.sender} author=${m.author} time=${m.sender === 'system' ? '' : m.time}
              delivery=${m.delivery ?? ''}
              >${m.image ? html`<img slot="attachment" src=${m.image} alt="Shared picture" />` : nothing}${m.text}</ds-message-bubble
            >`,
          )}
          ${this.typing ? html`<ds-typing-indicator label="Sarah is typing"></ds-typing-indicator>` : nothing}
        </ds-message-list>`;
    }
  }

  #renderOverlay(): TemplateResult | typeof nothing {
    if (this.menu === 'options') {
      return html`<ds-menu slot="overlay" open label="Chat options" @ds-close=${() => (this.menu = '')}
        @ds-select=${(e: CustomEvent<{ value: string }>) => this.#onMenuSelect(e.detail.value)}>
        <ds-menu-item value="transcript"><ds-icon slot="icon" name="download"></ds-icon>Download transcript</ds-menu-item>
        <ds-menu-item value="sounds"><ds-icon slot="icon" name="volume"></ds-icon>Sounds<span slot="end">${this.sounds ? 'On' : 'Off'}</span></ds-menu-item>
        <ds-menu-item value="end"><ds-icon slot="icon" name="power"></ds-icon>End chat</ds-menu-item>
      </ds-menu>`;
    }
    if (this.menu === 'attach') {
      return html`<ds-menu slot="overlay" open label="Attach" @ds-close=${() => (this.menu = '')}
        @ds-select=${(e: CustomEvent<{ value: string }>) => this.#onMenuSelect(e.detail.value)}>
        <ds-menu-item value="image"><ds-icon slot="icon" name="image"></ds-icon>Send an image</ds-menu-item>
        <ds-menu-item value="screenshot"><ds-icon slot="icon" name="camera"></ds-icon>Add screenshot</ds-menu-item>
      </ds-menu>`;
    }
    if (this.emojiOpen) {
      return html`<ds-emoji-picker slot="overlay" open @ds-close=${() => (this.emojiOpen = false)}
        @ds-emoji=${(e: CustomEvent<{ emoji: string }>) => {
          this.emojiOpen = false;
          this.querySelector<DsChatComposer>('ds-chat-composer')?.insertText(e.detail.emoji);
        }}></ds-emoji-picker>`;
    }
    return nothing;
  }

  protected override render(): TemplateResult {
    const chatting = this.view === 'chat';
    return html`<div class="story-widget-stage">
      <ds-chat-widget-layout position="absolute" corner=${this.corner}>
        <ds-greet-window slot="greet" ?open=${this.greetOpen && !this.open} heading="Need help with your plan?"
          text="We are online and happy to help." input
          @ds-open=${() => this.#toggle(true)} @ds-dismiss=${() => (this.greetOpen = false)}
          @ds-greet-submit=${(e: CustomEvent<{ text: string }>) => {
            this.#toggle(true);
            this.view = 'chat';
            void this.#send(e.detail.text);
          }}></ds-greet-window>
        <ds-chat-panel slot="panel" label="Chat with Acme" ?open=${this.open} ?expanded=${this.expanded}>
          ${chatting || this.view === 'closed'
            ? html`<ds-chat-header slot="header" heading="Acme support" status=${chatting ? 'Sarah · Online' : ''}
                presence=${chatting ? 'online' : ''} expandable ?expanded=${this.expanded}
                @ds-expand-toggle=${(e: CustomEvent<{ expanded: boolean }>) => (this.expanded = e.detail.expanded)}
                @ds-close=${() => this.#toggle(false)}>
                ${chatting
                  ? html`<ds-icon-button slot="actions" variant="subtle" label="Chat options" .expanded=${this.menu === 'options'}
                      @click=${() => (this.menu = this.menu === 'options' ? '' : 'options')}><ds-icon name="more-horizontal"></ds-icon></ds-icon-button>`
                  : nothing}
              </ds-chat-header>`
            : nothing}
          ${this.#renderBody()} ${this.#renderOverlay()}
          ${chatting
            ? html`<ds-chat-composer slot="composer" placeholder="Write a message…" attachments emoji ?emoji-open=${this.emojiOpen}
                @ds-send=${(e: CustomEvent<{ text: string }>) => this.#send(e.detail.text)}
                @ds-attach=${() => ((this.emojiOpen = false), (this.menu = this.menu === 'attach' ? '' : 'attach'))}
                @ds-emoji-toggle=${() => ((this.menu = ''), (this.emojiOpen = !this.emojiOpen))}></ds-chat-composer>`
            : nothing}
          <ds-chat-footer slot="footer">Powered by <a href="#">Acme</a></ds-chat-footer>
        </ds-chat-panel>
        ${this.#renderTrigger()}
      </ds-chat-widget-layout>
      <ds-confirm-dialog ?open=${this.confirmOpen} heading="End chat" message="Are you sure you want to end this chat?"
        confirm-label="End chat" @ds-cancel=${() => (this.confirmOpen = false)}
        @ds-confirm=${() => ((this.confirmOpen = false), (this.view = 'closed'))}></ds-confirm-dialog>
      <ds-image-cropper ?open=${Boolean(this.cropSrc)} src=${this.cropSrc} @ds-cancel=${() => (this.cropSrc = '')}
        @ds-crop=${(e: CustomEvent<CropDetail>) => {
          this.cropSrc = '';
          void this.#send('', e.detail.dataUrl);
        }}></ds-image-cropper>
    </div>`;
  }
}

if (!customElements.get('ds-story-chat-widget')) customElements.define('ds-story-chat-widget', StoryChatWidget);

interface Args {
  corner: WidgetCorner;
  trigger: 'launcher' | 'chatbar';
}

const meta = {
  title: 'Templates/Chat widget',
  component: 'ds-chat-widget-layout',
  tags: ['!autodocs'],
  args: { corner: 'end', trigger: 'launcher' },
  // The story renders the demo widget, which takes these two; the layout's other properties are documented, not wired.
  parameters: { controls: { include: ['corner', 'trigger'] } },
  argTypes: {
    corner: { control: 'inline-radio', options: ['end', 'start'] },
    trigger: { control: 'inline-radio', options: ['launcher', 'chatbar'] },
  },
  render: ({ corner, trigger }) => html`<ds-story-chat-widget corner=${corner} trigger=${trigger}></ds-story-chat-widget>`,
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<Args>;

/** Click the greeting or the launcher and follow the flow. */
export const Widget: Story = {};
/** The same widget with a bar instead of a round launcher. */
export const WithChatbar: Story = { args: { trigger: 'chatbar' } };
/** The bottom inline-start corner (bottom left in left-to-right text). */
export const StartCorner: Story = { args: { corner: 'start' } };
