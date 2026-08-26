import { EmptyState } from '@/components/ui/states';

export default function NotificationsPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900">Notifications</h1>
      <EmptyState
        title="No notifications to show yet"
        description="Notification details will land in a later task."
      />
    </div>
  );
}
