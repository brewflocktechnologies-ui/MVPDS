import { css } from 'lit';

/**
 * A short motion that draws the eye to an element (a launcher, a greeting's
 * icon): `pulse` grows and shrinks, `bounce` hops, `float` drifts up and back,
 * `wiggle` rocks. `none` is still.
 */
export type AttentionMotion = 'none' | 'pulse' | 'bounce' | 'float' | 'wiggle';

export const attentionMotions: readonly AttentionMotion[] = ['none', 'pulse', 'bounce', 'float', 'wiggle'];

/**
 * Styles for `data-attention="<motion>"` on an element of the component's own
 * shadow tree. The motion plays a few times and stops, within five seconds
 * (WCAG 2.2.2: no automatic movement longer than that), pauses while the
 * component is hovered or focused, and never plays under reduced motion.
 * Timing comes from the motion tokens; distances from the spacing tokens.
 */
export const attentionStyles = css`
  [data-attention] {
    display: inline-flex;
    animation-duration: calc(var(--ds-motion-duration-slow) * 5);
    animation-timing-function: var(--ds-motion-easing-standard);
    animation-iteration-count: 3;
  }
  [data-attention='pulse'] {
    animation-name: ds-attention-pulse;
  }
  [data-attention='bounce'] {
    animation-name: ds-attention-bounce;
  }
  [data-attention='float'] {
    animation-name: ds-attention-float;
  }
  [data-attention='wiggle'] {
    animation-name: ds-attention-wiggle;
  }
  :host(:hover) [data-attention],
  :host(:focus-within) [data-attention] {
    animation-play-state: paused;
  }
  @keyframes ds-attention-pulse {
    0%,
    100% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.08);
    }
  }
  @keyframes ds-attention-bounce {
    0%,
    50%,
    100% {
      transform: translateY(0);
    }
    20% {
      transform: translateY(calc(-1 * var(--ds-spacing-s)));
    }
    35% {
      transform: translateY(calc(-1 * var(--ds-spacing-xxs)));
    }
  }
  @keyframes ds-attention-float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(calc(-1 * var(--ds-spacing-xs)));
    }
  }
  @keyframes ds-attention-wiggle {
    0%,
    40%,
    100% {
      transform: rotate(0);
    }
    10%,
    30% {
      transform: rotate(-8deg);
    }
    20% {
      transform: rotate(8deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    [data-attention] {
      animation: none;
    }
  }
`;
