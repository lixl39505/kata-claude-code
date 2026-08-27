'use client';

/**
 * Dashboard stat card — a clickable summary tile that navigates to the
 * matching issue list. The number is passed in as-is by the caller
 * (0 when there is no data); the card never substitutes its own value.
 */

import Link from 'next/link';

interface StatCardProps {
  label: string;
  value: number;
  href: string;
  testId: string;
}

export function StatCard({ label, value, href, testId }: StatCardProps) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className="block rounded-lg border border-gray-200 bg-white px-5 py-4 hover:border-gray-400 hover:bg-gray-50"
    >
      <span className="block text-sm font-medium text-gray-500">{label}</span>
      <span className="mt-1 block text-3xl font-semibold text-gray-900">
        {value}
      </span>
    </Link>
  );
}
