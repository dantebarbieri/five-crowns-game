import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const LINKS = [
  { to: '/play', label: 'Play' },
  { to: '/rules', label: 'Rules' },
  { to: '/simulator', label: 'Simulator' },
  { to: '/replay', label: 'Replays' },
];

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark);
    localStorage.setItem('theme', dark ? 'light' : 'dark');
    setDark(!dark);
  };
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? 'Use the light theme' : 'Use the dark theme'}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}

export function SiteHeader() {
  const { pathname } = useLocation();
  const online = pathname === '/online' || pathname.startsWith('/rooms/');
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex min-h-13 max-w-6xl flex-wrap items-center gap-1 px-3 sm:px-6">
        <Link to="/" className="mr-auto flex items-center gap-2 rounded-md" aria-label="Five Crowns, home">
          <img src="/favicon.svg" alt="" className="size-8" />
          <span className="font-display text-xl font-bold max-sm:hidden">Five Crowns</span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap">
          {LINKS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-2 py-2 text-sm font-medium sm:px-3',
                  isActive || (online && to === '/play')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
      Unofficial fan project. Five Crowns is a trademark of its owner, who is not involved with and does not endorse
      this site. All artwork here is original.{' '}
      <Link to="/gallery" className="underline underline-offset-4">
        See every card
      </Link>
    </footer>
  );
}
