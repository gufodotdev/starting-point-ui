import { articleToMarkdown, getArticle, getArticles } from "@/lib/articles";
import { docToMarkdown } from "@/lib/doc-markdown";
import { getAllDocSlugs, getDocBySlug } from "@/lib/mdx";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const articles = getArticles().map(({ slug }) => ["articles", slug]);
  return [...(await getAllDocSlugs()), ...articles].map((slug) => ({ slug }));
}

async function getMarkdown(slug: string[]): Promise<string | undefined> {
  if (slug[0] === "articles") {
    const article = getArticle(slug.slice(1).join("/"));
    return article && articleToMarkdown(article);
  }
  const doc = await getDocBySlug(slug);
  return doc ? docToMarkdown(doc) : undefined;
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const body = await getMarkdown(slug);
  if (body === undefined) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
