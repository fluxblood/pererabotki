import type { ReactNode } from 'react';
import { AppLogo, Icon } from './Icons';

export function PageHeader({
  eyebrow,
  title,
  actions,
  onBack,
}: {
  eyebrow?: ReactNode;
  title: string;
  actions?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className={`page-header ${onBack ? 'page-header--back' : ''}`}>
      <div className="page-header__lead">
        {onBack ? (
          <button className="icon-button icon-button--glass" onClick={onBack} aria-label="Назад">
            <Icon name="chevron-left" size={22} />
          </button>
        ) : (
          <AppLogo size={38} />
        )}
        <div className="page-header__titles">
          {eyebrow && <div className="page-header__eyebrow">{eyebrow}</div>}
          <h1>{title}</h1>
        </div>
      </div>
      <div className="page-header__actions">{actions}</div>
    </header>
  );
}

export function IconAction({
  icon,
  label,
  onClick,
  accent = false,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${accent ? 'icon-button--accent' : 'icon-button--glass'}`}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
