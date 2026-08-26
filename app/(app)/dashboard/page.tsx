import { EmptyState } from '@/components/ui/states';

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
      <EmptyState
        title="Dashboard is coming soon"
        description="Charts and summaries will land in a later task."
      />
    </div>
  );
}
