import { IssueList } from '@/components/issues/IssueList';

export default async function ProjectIssuesPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <IssueList fixedProjectId={projectId} />;
}
