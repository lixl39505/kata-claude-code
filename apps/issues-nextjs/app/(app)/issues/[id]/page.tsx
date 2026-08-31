import { IssueDetail } from '@/components/issues/IssueDetail';

export default async function IssueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ projectId?: string }>;
}) {
  const [{ id }, { projectId }] = await Promise.all([params, searchParams]);
  return <IssueDetail issueId={id} projectId={projectId} />;
}
