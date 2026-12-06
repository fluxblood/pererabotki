import { Icon, type IconName } from './Icons';

export type TabId = 'home' | 'calendar' | 'history' | 'stats' | 'salary';

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Обзор', icon: 'home' },
  { id: 'calendar', label: 'Календарь', icon: 'calendar' },
  { id: 'history', label: 'История', icon: 'history' },
  { id: 'stats', label: 'Аналитика', icon: 'chart' },
  { id: 'salary', label: 'Зарплата', icon: 'wallet' },
];

export function TabBar({
  active,
  onChange,
}: {
  active: TabId | null;
  onChange: (tab: TabId) => void;
}) {
  return (
    <nav className="tabbar" aria-label="Основная навигация">
      <div className="tabbar__glass">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={`tabbar__item ${active === tab.id ? 'is-active' : ''}`}
            onClick={() => onChange(tab.id)}
            aria-current={active === tab.id ? 'page' : undefined}
          >
            <span className="tabbar__icon">
              <Icon name={tab.icon} size={22} />
            </span>
            <span className="tabbar__label">{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
