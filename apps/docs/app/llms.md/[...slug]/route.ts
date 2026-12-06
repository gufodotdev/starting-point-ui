import { docToMarkdown } from "@/lib/doc-markdown";
import { getAllDocSlugs, getDocBySlug } from "@/lib/mdx";

export const dynamic = "force-static";

export async function generateStaticParams() {
  return (await getAllDocSlugs()).map((slug) => ({ slug }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);
  if (!doc) {
    return new Response("Not found", { status: 404 });
  }

  const body = docToMarkdown(doc);

  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
