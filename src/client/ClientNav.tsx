import { Icon } from '../ui/icons';

// The client app's navigation: Today and Settings, a tab bar at the bottom (thumb reach on a phone).
export function ClientNav({ active }: { active: 'today' | 'settings' }) {
  const tabs = [
    { id: 'today', href: '#/today', label: 'Today', icon: 'today' },
    { id: 'settings', href: '#/settings', label: 'Settings', icon: 'settings' },
  ] as const;
  return (
    <nav className="client-nav" aria-label="App">
      {tabs.map((t) => (
        <a key={t.id} href={t.href} className={'nav-item' + (active === t.id ? ' on' : '')} aria-current={active === t.id ? 'page' : undefined} data-testid={`nav-${t.id}`}>
          <Icon name={t.icon} /><span>{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
