import { EmptyState } from '@/components/ui/states';

export default function IssuesPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Issues</h1>
      <EmptyState
        title="No issues to show yet"
        description="Issue management UI will land in a later task."
      />
    </div>
  );
}
