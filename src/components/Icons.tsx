import type { SVGProps } from 'react';

export type IconName =
  | 'home'
  | 'calendar'
  | 'chart'
  | 'history'
  | 'wallet'
  | 'settings'
  | 'plus'
  | 'close'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'trash'
  | 'edit'
  | 'download'
  | 'upload'
  | 'check'
  | 'alert'
  | 'info'
  | 'refresh'
  | 'database'
  | 'shield'
  | 'moon'
  | 'sun'
  | 'monitor'
  | 'share'
  | 'clock'
  | 'briefcase'
  | 'sparkles'
  | 'arrow-up-right'
  | 'arrow-down-right'
  | 'file'
  | 'sliders'
  | 'cloud-off'
  | 'gift'
  | 'lock';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

const common = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function Icon({ name, size = 22, ...props }: IconProps) {
  const content = (() => {
    switch (name) {
      case 'home':
        return (
          <>
            <path d="M3.5 10.7 12 3.8l8.5 6.9" />
            <path d="M5.7 9.3v10.2h12.6V9.3" />
            <path d="M9.5 19.5v-5.4h5v5.4" />
          </>
        );
      case 'calendar':
        return (
          <>
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M7.5 3.2v3.5M16.5 3.2v3.5M3.5 9.3h17" />
            <path d="M7.6 13h.01M12 13h.01M16.4 13h.01M7.6 16.8h.01M12 16.8h.01" />
          </>
        );
      case 'chart':
        return (
          <>
            <path d="M4 20V10.5M9.3 20V4.5M14.7 20v-6.7M20 20V7.8" />
            <path d="M2.8 20h18.4" />
          </>
        );
      case 'history':
        return (
          <>
            <path d="M4.2 5.5V10h4.5" />
            <path d="M4.9 9.8A8.2 8.2 0 1 1 4.3 15" />
            <path d="M12 7.8V12l2.9 1.7" />
          </>
        );
      case 'wallet':
        return (
          <>
            <path d="M4 7.2A2.7 2.7 0 0 1 6.7 4.5h10.8a2 2 0 0 1 2 2v1.3" />
            <rect x="3.5" y="7.2" width="17" height="12.3" rx="3" />
            <path d="M16.2 12.4h4.3v3h-4.3a1.5 1.5 0 0 1 0-3Z" />
          </>
        );
      case 'settings':
        return (
          <>
            <circle cx="12" cy="12" r="3.1" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.98 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.62 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.62 8.94a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 8.98 4.6a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.04 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87 1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" />
          </>
        );
      case 'plus':
        return <path d="M12 5v14M5 12h14" />;
      case 'close':
        return <path d="m6 6 12 12M18 6 6 18" />;
      case 'chevron-left':
        return <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />;
      case 'chevron-right':
        return <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />;
      case 'chevron-down':
        return <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />;
      case 'trash':
        return (
          <>
            <path d="M4 6.8h16M9.2 3.8h5.6M6.4 6.8l.9 13a1.7 1.7 0 0 0 1.7 1.5h6a1.7 1.7 0 0 0 1.7-1.5l.9-13" />
            <path d="M10 10.3v7.2M14 10.3v7.2" />
          </>
        );
      case 'edit':
        return (
          <>
            <path d="m4 16.7-.8 4.1 4.1-.8L20 7.3 16.7 4 4 16.7Z" />
            <path d="m14.8 5.9 3.3 3.3" />
          </>
        );
      case 'download':
        return (
          <>
            <path d="M12 3.5v11.2M7.5 10.4l4.5 4.5 4.5-4.5" />
            <path d="M4 16.5v2.2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.2" />
          </>
        );
      case 'upload':
        return (
          <>
            <path d="M12 15V3.8M7.5 8.3 12 3.8l4.5 4.5" />
            <path d="M4 16.5v2.2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.2" />
          </>
        );
      case 'check':
        return <path d="m4.5 12.5 5 5 10-11" />;
      case 'alert':
        return (
          <>
            <path d="M12 3.8 2.8 19.6a1.2 1.2 0 0 0 1 1.8h16.4a1.2 1.2 0 0 0 1-1.8L12 3.8Z" />
            <path d="M12 9v4.5M12 17.2h.01" />
          </>
        );
      case 'info':
        return (
          <>
            <circle cx="12" cy="12" r="8.8" />
            <path d="M12 11v5.2M12 7.8h.01" />
          </>
        );
      case 'refresh':
        return (
          <>
            <path d="M20 4v5h-5" />
            <path d="M19.2 9A8 8 0 1 0 20 14" />
          </>
        );
      case 'database':
        return (
          <>
            <ellipse cx="12" cy="5.4" rx="7.6" ry="3" />
            <path d="M4.4 5.4v6.2c0 1.7 3.4 3 7.6 3s7.6-1.3 7.6-3V5.4" />
            <path d="M4.4 11.6v6.2c0 1.7 3.4 3 7.6 3s7.6-1.3 7.6-3v-6.2" />
          </>
        );
      case 'shield':
        return (
          <>
            <path d="M12 2.8 4.8 5.7v5.8c0 4.6 2.9 8 7.2 9.7 4.3-1.7 7.2-5.1 7.2-9.7V5.7L12 2.8Z" />
            <path d="m9 11.7 2 2 4.1-4.5" />
          </>
        );
      case 'moon':
        return <path d="M20.2 14.2A8.3 8.3 0 0 1 9.8 3.8 8.5 8.5 0 1 0 20.2 14.2Z" />;
      case 'sun':
        return (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M2.5 12h2M19.5 12h2M4.5 19.5l1.4-1.4M18.1 5.9l1.4-1.4" />
          </>
        );
      case 'monitor':
        return (
          <>
            <rect x="3" y="4" width="18" height="12" rx="2.5" />
            <path d="M9 20h6M12 16v4" />
          </>
        );
      case 'share':
        return (
          <>
            <path d="M12 3.5v11M8.3 6.9 12 3.2l3.7 3.7" />
            <path d="M6.5 10.5H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5" />
          </>
        );
      case 'clock':
        return (
          <>
            <circle cx="12" cy="12" r="8.8" />
            <path d="M12 7v5.4l3.5 2" />
          </>
        );
      case 'briefcase':
        return (
          <>
            <rect x="3" y="7" width="18" height="13" rx="3" />
            <path d="M8.5 7V5.4a1.8 1.8 0 0 1 1.8-1.8h3.4a1.8 1.8 0 0 1 1.8 1.8V7M3 12h18" />
          </>
        );
      case 'sparkles':
        return (
          <>
            <path d="m12 3 1.5 4.4L18 9l-4.5 1.6L12 15l-1.5-4.4L6 9l4.5-1.6L12 3Z" />
            <path d="m18.5 14 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" />
            <path d="m5 14 .6 1.6 1.6.6-1.6.6L5 18.4l-.6-1.6L2.8 16.2l1.6-.6L5 14Z" />
          </>
        );
      case 'arrow-up-right':
        return <path d="M6 18 18 6M8.5 6H18v9.5" />;
      case 'arrow-down-right':
        return <path d="M6 6l12 12M18 8.5V18H8.5" />;
      case 'file':
        return (
          <>
            <path d="M6 2.8h7.4L19 8.4v12.8H6V2.8Z" />
            <path d="M13.4 2.8v5.6H19M9 12h6M9 15.5h6" />
          </>
        );
      case 'sliders':
        return (
          <>
            <path d="M4 7h8M16 7h4M4 17h4M12 17h8" />
            <circle cx="14" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </>
        );
      case 'cloud-off':
        return (
          <>
            <path d="m3 3 18 18" />
            <path d="M7.1 7.1A5 5 0 0 0 6.5 17h10.2M9.5 5.3A5.5 5.5 0 0 1 18.4 10 4 4 0 0 1 20 17.6" />
          </>
        );
      case 'gift':
        return (
          <>
            <rect x="3.5" y="9" width="17" height="12" rx="2" />
            <path d="M3.5 13h17M12 9v12" />
            <path d="M12 9c-2.8 0-5.6-1-5.6-3.3A2.2 2.2 0 0 1 8.6 3.5C10.7 3.5 12 9 12 9ZM12 9c2.8 0 5.6-1 5.6-3.3a2.2 2.2 0 0 0-2.2-2.2C13.3 3.5 12 9 12 9Z" />
          </>
        );
      case 'lock':
        return (
          <>
            <rect x="4.5" y="10" width="15" height="11" rx="2.8" />
            <path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14.2v2.6" />
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      {...common}
      {...props}
    >
      {content}
    </svg>
  );
}

export function AppLogo({ size = 48 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="app-logo"
    >
      <defs>
        <linearGradient id="logo-bg" x1="8" y1="4" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3DA5FF" />
          <stop offset="0.52" stopColor="#0A6CFF" />
          <stop offset="1" stopColor="#7A5CFF" />
        </linearGradient>
        <linearGradient id="logo-glass" x1="14" y1="10" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0.78" />
          <stop offset="1" stopColor="white" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#logo-bg)" />
      <circle cx="32" cy="32" r="20" fill="none" stroke="white" strokeOpacity="0.32" strokeWidth="2" />
      <path d="M32 18v15l10 6" fill="none" stroke="white" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 20a18 18 0 0 0-4 12" fill="none" stroke="url(#logo-glass)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="46" cy="17" r="5" fill="#FFD66B" />
      <path d="M46 14v3.2l2 1.2" fill="none" stroke="#6B4B00" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
