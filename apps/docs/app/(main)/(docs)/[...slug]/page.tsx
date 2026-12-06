import { notFound } from "next/navigation";
import { docToMarkdown } from "@/lib/doc-markdown";
import { getDocBySlug, getAllDocSlugs } from "@/lib/mdx";
import { CustomMDX } from "@/components/mdx";
import { PageActions } from "@/components/page-actions";
import type { Metadata } from "next";

type Props = {
  params: Promise<{ slug: string[] }>;
};

export async function generateStaticParams() {
  return (await getAllDocSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);
  if (!doc) return {};

  const title = doc.metadata.seoTitle ?? doc.metadata.title;
  const description = doc.metadata.description;
  const url = `/${slug.join("/")}`;
  const cardTitle = slug[0] === "components"
    ? title.replace(/^Tailwind CSS /, "")
    : title;
  const cardDescription = description.replace(/\s*Easily customizable\.$/, "");
  const image = `/og?title=${encodeURIComponent(cardTitle)}&description=${encodeURIComponent(cardDescription)}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      type: "article",
      siteName: "Starting Point UI",
      locale: "en_US",
      url,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);

  if (!doc) {
    notFound();
  }

  const content = doc.content.trim();
  const split = content.search(/\n\s*\n/);
  const intro = split === -1 ? content : content.slice(0, split);
  const body = split === -1 ? "" : content.slice(split);

  return (
    <>
      <header className="mb-10">
        <div className="flex items-center justify-between gap-4">
          <h1 id="introduction" className="scroll-mt-18 text-[1.75rem] leading-normal font-semibold text-foreground">
            {doc.metadata.title}
          </h1>
          <PageActions slug={slug} markdown={docToMarkdown(doc)} />
        </div>
        <div className="mt-3 max-w-3xl text-lg text-muted-foreground">
          <CustomMDX source={intro} />
        </div>
      </header>
      <CustomMDX source={body} />
    </>
  );
}
