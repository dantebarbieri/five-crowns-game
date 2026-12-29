import { useEffect, useRef } from 'react';
import type { AccountHeaderElement } from '@danteb/accounts-client/header';
import { useOnline } from '@/lib/accounts';

/** The account widget shared by every game on this site. Nothing without accounts. */
export function AccountBar() {
  const { client } = useOnline();
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!client) return;
    let el: AccountHeaderElement | null = null;
    let current = true;
    void import('@danteb/accounts-client/header').then(({ registerAccountHeader }) => {
      if (!current) return;
      registerAccountHeader();
      el = document.createElement('accounts-header') as AccountHeaderElement;
      el.client = client;
      host.current?.append(el);
    });
    return () => {
      current = false;
      if (el) el.client = null;
      el?.remove();
    };
  }, [client]);
  if (!client) return null;
  return <div ref={host} className="mx-auto min-h-14 max-w-6xl px-3 pt-2 sm:px-6" />;
}
