import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import './Button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'subtle';
export type ButtonSize = 'small' | 'medium';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual emphasis. Defaults to `secondary`. */
  variant?: ButtonVariant;
  /** Control size. Defaults to `medium`. */
  size?: ButtonSize;
  /** Leading icon. Decorative: give the button a text label or `aria-label`. */
  icon?: ReactNode;
  /** Stretch to the width of the container. */
  fullWidth?: boolean;
}

/**
 * The one Button implementation. Styled exclusively by canonical `--ds-*`
 * tokens, so the theme (and tenant) decide its shape, colour and density.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'medium', icon, fullWidth = false, type = 'button', className, children, ...rest },
  ref,
) {
  const classes = [
    'ds-button',
    `ds-button--${variant}`,
    `ds-button--${size}`,
    fullWidth ? 'ds-button--full-width' : null,
    icon && (children === undefined || children === null || children === false) ? 'ds-button--icon-only' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button ref={ref} type={type} className={classes} {...rest}>
      {icon ? (
        <span className="ds-button__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children !== undefined && children !== null && children !== false ? (
        <span className="ds-button__label">{children}</span>
      ) : null}
    </button>
  );
});
