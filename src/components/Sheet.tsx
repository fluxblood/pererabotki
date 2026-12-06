import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons';

interface SheetProps {
  open: boolean;
  title?: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Sheet({ open, title, eyebrow, onClose, children, footer, className = '' }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    document.body.style.overflow = 'hidden';
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="sheet-backdrop" onMouseDown={onClose} role="presentation">
      <section
        className={`sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Диалог'}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet__grabber" aria-hidden="true" />
        {(title || eyebrow) && (
          <header className="sheet__header">
            <div className="sheet__titles">
              {eyebrow && <span className="sheet__eyebrow">{eyebrow}</span>}
              {title && <h2 className="sheet__title">{title}</h2>}
            </div>
            <button className="icon-button icon-button--soft" onClick={onClose} aria-label="Закрыть">
              <Icon name="close" size={19} />
            </button>
          </header>
        )}
        <div className="sheet__body">{children}</div>
        {footer && <footer className="sheet__footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Удалить',
  cancelLabel = 'Отмена',
  destructive = true,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <div className="button-row">
          <button className="button button--glass" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            className={`button ${destructive ? 'button--danger' : 'button--primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <p className="dialog-copy">{message}</p>
    </Sheet>
  );
}
