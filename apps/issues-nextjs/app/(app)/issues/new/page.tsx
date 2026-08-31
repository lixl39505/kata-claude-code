import { CreateIssueForm } from '@/components/issues/CreateIssueForm';

export default async function NewIssuePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  const { projectId } = await searchParams;
  return <CreateIssueForm initialProjectId={projectId} />;
}
