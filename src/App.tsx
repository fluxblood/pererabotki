import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { AppDataProvider, useAppData } from './context/AppData';
import { ToastProvider } from './components/Toast';
import { TabBar, type TabId } from './components/TabBar';
import { Dashboard } from './components/Dashboard';
import { CalendarScreen } from './components/CalendarScreen';
import { StatsScreen } from './components/StatsScreen';
import { HistoryScreen } from './components/HistoryScreen';
import { SalaryScreen } from './components/SalaryScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ShiftEditor } from './components/ShiftEditor';
import { AppLogo, Icon } from './components/Icons';
import { todayKey } from './lib/dates';

type Route = TabId | 'settings';

const TAB_ROUTES: TabId[] = ['home', 'calendar', 'history', 'stats', 'salary'];

function parseRoute(hash: string): Route {
  const value = hash.replace(/^#\/?/, '');
  if (value === 'settings') return 'settings';
  return (TAB_ROUTES as string[]).includes(value) ? (value as TabId) : 'home';
}

function routeHash(route: Route): string {
  return `#/${route}`;
}

function ThemeController() {
  const { settings } = useAppData();
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      if (settings.theme === 'system') root.removeAttribute('data-theme');
      else root.dataset.theme = settings.theme;
      root.style.colorScheme = dark ? 'dark' : 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#0a0c12' : '#f3f6fb');
      if (Capacitor.isNativePlatform()) {
        void SystemBars.setStyle({
          style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
        }).catch(() => undefined);
      }
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);
  return null;
}

function LoadingScreen() {
  return (
    <div className="launch-screen">
      <div className="launch-screen__glow" />
      <AppLogo size={78} />
      <h1>Переработки</h1>
      <p>Считаем часы и заработок</p>
      <div className="launch-loader"><span /></div>
    </div>
  );
}

function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="launch-screen launch-screen--error">
      <div className="launch-screen__glow" />
      <span className="launch-screen__error-icon"><Icon name="alert" size={34} /></span>
      <h1>Нет доступа к данным</h1>
      <p>
        Приложению не удалось открыть IndexedDB. Проверьте настройки Safari и попробуйте снова.
      </p>
      <button className="button button--primary" onClick={onRetry}>
        <Icon name="refresh" size={18} /> Повторить
      </button>
    </div>
  );
}

function AppShell() {
  const { ready, error, retryLoad, shifts } = useAppData();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [editor, setEditor] = useState<{ open: boolean; date: string; shiftId?: string | null }>({
    open: false,
    date: todayKey(),
    shiftId: null,
  });
  const lastTab = useRef<TabId>(route === 'settings' ? 'home' : route);

  useEffect(() => {
    if (!window.history.state?.pererabotki) {
      window.history.replaceState(
        { pererabotki: true, route, canBack: false },
        '',
        routeHash(route),
      );
    }
    const onPopState = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      if (next !== 'settings') lastTab.current = next;
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [route]);

  const openTab = useCallback((tab: TabId) => {
    lastTab.current = tab;
    setRoute(tab);
    if (window.location.hash !== routeHash(tab)) {
      window.history.replaceState(
        { pererabotki: true, route: tab, canBack: false },
        '',
        routeHash(tab),
      );
    }
    window.scrollTo(0, 0);
  }, []);

  const openSettings = useCallback(() => {
    if (route !== 'settings') {
      window.history.pushState(
        { pererabotki: true, route: 'settings', canBack: true },
        '',
        routeHash('settings'),
      );
    }
    setRoute('settings');
    window.scrollTo(0, 0);
  }, [route]);

  const closeSettings = useCallback(() => {
    if (window.history.state?.canBack) {
      window.history.back();
    } else {
      openTab(lastTab.current);
    }
  }, [openTab]);

  const openShift = useCallback(
    (date?: string, shiftId?: string | null) => {
      const targetDate = date ?? todayKey();
      const existing = shiftId ? null : shifts.find((shift) => shift.date === targetDate);
      setEditor({
        open: true,
        date: targetDate,
        shiftId: shiftId ?? existing?.id ?? null,
      });
    },
    [shifts],
  );

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let removeListener: (() => Promise<void>) | null = null;
    void import('@capacitor/app').then(({ App: NativeApp }) => {
      if (disposed) return;
      void NativeApp.addListener('backButton', () => {
        if (editor.open) {
          setEditor((current) => ({ ...current, open: false }));
          return;
        }
        if (route === 'settings') {
          closeSettings();
          return;
        }
        if (route !== 'home') {
          openTab('home');
          return;
        }
        void NativeApp.exitApp();
      }).then((handle) => {
        if (disposed) void handle.remove();
        else removeListener = () => handle.remove();
      });
    });
    return () => {
      disposed = true;
      if (removeListener) void removeListener();
    };
  }, [closeSettings, editor.open, openTab, route]);

  if (error) return <ErrorScreen onRetry={retryLoad} />;
  if (!ready) return <LoadingScreen />;

  return (
    <>
      <ThemeController />
      <div className="app-background" aria-hidden="true">
        <span className="app-background__blob app-background__blob--blue" />
        <span className="app-background__blob app-background__blob--purple" />
        <span className="app-background__blob app-background__blob--orange" />
      </div>
      <div className="app-shell">
        <main className="app-main">
          <div className="screen-transition" key={route}>
            {route === 'home' && (
              <Dashboard
                onAdd={openShift}
                onEdit={(shift) => openShift(shift.date, shift.id)}
                onNavigate={openTab}
                onSettings={openSettings}
              />
            )}
            {route === 'calendar' && (
              <CalendarScreen
                onAdd={(date) => openShift(date)}
                onEdit={(shift) => openShift(shift.date, shift.id)}
                onSettings={openSettings}
              />
            )}
            {route === 'stats' && (
              <StatsScreen onAdd={openShift} onSettings={openSettings} />
            )}
            {route === 'history' && (
              <HistoryScreen
                onAdd={openShift}
                onEdit={(shift) => openShift(shift.date, shift.id)}
                onSettings={openSettings}
              />
            )}
            {route === 'salary' && <SalaryScreen onSettings={openSettings} />}
            {route === 'settings' && <SettingsScreen onBack={closeSettings} />}
          </div>
        </main>
        <TabBar active={route === 'settings' ? null : route} onChange={openTab} />
        <ShiftEditor
          open={editor.open}
          date={editor.date}
          shiftId={editor.shiftId}
          onClose={() => setEditor((current) => ({ ...current, open: false }))}
        />
      </div>
    </>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </AppDataProvider>
  );
}
