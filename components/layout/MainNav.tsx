'use client';

/**
 * Primary navigation: Projects / Issues / Notifications / Dashboard.
 * Active state is derived from the current pathname.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UnreadCountBadge } from '@/components/notifications/UnreadCountBadge';

interface NavItem {
  label: string;
  href: string;
  withUnreadBadge?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Projects', href: '/projects' },
  { label: 'Issues', href: '/issues' },
  { label: 'Notifications', href: '/notifications', withUnreadBadge: true },
  { label: 'Dashboard', href: '/dashboard' },
];

export function MainNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="flex items-center gap-1">
      <ul className="flex flex-wrap items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-active={active ? 'true' : 'false'}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                  active
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                }`}
              >
                {item.label}
                {item.withUnreadBadge && <UnreadCountBadge />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
