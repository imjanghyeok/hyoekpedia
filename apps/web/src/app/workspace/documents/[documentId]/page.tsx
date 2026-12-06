import { DocumentPageContent } from "../document-page";
export default async function DocumentPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <DocumentPageContent documentId={documentId} blogMode />;
}
