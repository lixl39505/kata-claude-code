'use client';

/**
 * Primary navigation: Projects / Issues / Notifications / Dashboard,
 * plus an admin-only Users entry (role management).
 * Active state is derived from the current pathname.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { UnreadCountBadge } from '@/components/notifications/UnreadCountBadge';
import { isAdmin } from '@/lib/ui/permissions';

interface NavItem {
  label: string;
  href: string;
  withUnreadBadge?: boolean;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Projects', href: '/projects' },
  { label: 'Issues', href: '/issues' },
  { label: 'Notifications', href: '/notifications', withUnreadBadge: true },
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Users', href: '/admin/users', adminOnly: true },
];

export function MainNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  return (
    <nav aria-label="Main navigation" className="flex items-center gap-1">
      <ul className="flex flex-wrap items-center gap-1">
        {NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin(user)).map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                data-active={active ? 'true' : 'false'}
                data-testid={`main-nav-${item.label.toLowerCase()}`}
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
