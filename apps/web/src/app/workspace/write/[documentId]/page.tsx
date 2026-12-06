import { DocumentPageContent } from "../../documents/document-page";
export default async function BlogEditPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <DocumentPageContent documentId={documentId} blogMode />;
}
