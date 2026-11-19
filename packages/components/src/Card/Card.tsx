import type { HTMLAttributes, ReactNode } from 'react';
import './Card.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Card heading, rendered as `<h3 class="ds-card__title">`. */
  title?: ReactNode;
  /** Secondary line under the title. */
  subtitle?: ReactNode;
  /** Controls rendered at the right of the header. */
  actions?: ReactNode;
  /** Content rendered in a footer region below the body. */
  footer?: ReactNode;
  /** Body padding. Defaults to `normal`. */
  padding?: 'none' | 'normal';
}

/** The one Card implementation: a token-styled surface with optional header and footer. */
export function Card({
  title,
  subtitle,
  actions,
  footer,
  padding = 'normal',
  className,
  children,
  ...rest
}: CardProps) {
  const hasHeading = title != null || subtitle != null;
  const hasHeader = hasHeading || actions != null;
  const classes = ['ds-card', `ds-card--padding-${padding}`, className].filter(Boolean).join(' ');

  return (
    <div className={classes} {...rest}>
      {hasHeader ? (
        <div className="ds-card__header">
          {hasHeading ? (
            <div className="ds-card__heading">
              {title != null ? <h3 className="ds-card__title">{title}</h3> : null}
              {subtitle != null ? <p className="ds-card__subtitle">{subtitle}</p> : null}
            </div>
          ) : null}
          {actions != null ? <div className="ds-card__actions">{actions}</div> : null}
        </div>
      ) : null}
      {children != null ? <div className="ds-card__body">{children}</div> : null}
      {footer != null ? <div className="ds-card__footer">{footer}</div> : null}
    </div>
  );
}
