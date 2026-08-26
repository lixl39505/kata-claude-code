import { EmptyState } from '@/components/ui/states';

export default function ProjectsPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Projects</h1>
      <EmptyState
        title="No projects to show yet"
        description="Project management UI will land in a later task."
      />
    </div>
  );
}
