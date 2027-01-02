import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CustomMDX } from "@/components/mdx";
import { baseUrl, coverImage, formatDate, getArticle, getArticles } from "@/lib/articles";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};

  const { title, description, date, cover } = article;
  const url = `/articles/${slug}`;
  const image = coverImage(slug);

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
      publishedTime: date.toISOString(),
      images: [{ url: image, width: 1920, height: 1200, alt: cover }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

function ArticleImage({ alt, ...props }: React.ComponentProps<"img">) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} width={1920} height={1200} loading="lazy" {...props} />;
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const { title, description, date, cover, content } = article;
  const published = date.toISOString().slice(0, 10);
  const organization = { "@type": "Organization", name: "Starting Point UI", url: baseUrl };
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    image: `${baseUrl}${coverImage(slug)}`,
    datePublished: published,
    mainEntityOfPage: `${baseUrl}/articles/${slug}`,
    author: organization,
    publisher: organization,
  };

  return (
    <article className="container max-w-4xl pt-12 pb-20 md:pt-20 md:pb-32">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c") }} />
      <header className="mx-auto max-w-2xl">
        <time dateTime={published} className="text-sm text-muted-foreground">
          {formatDate(date)}
        </time>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance md:text-5xl md:leading-[1.1]">{title}</h1>
      </header>
      <ArticleImage src={coverImage(slug)} alt={cover} loading="eager" className="my-8 h-auto w-full rounded-xl md:my-12" />
      <div className="typeset text-base text-balance leading-relaxed md:text-pretty md:text-lg md:leading-[1.65] *:mx-auto *:max-w-2xl [&>h2]:tracking-tight md:[&>h2]:mt-14 md:[&>h2]:text-2xl [&>:has(img)]:my-8 [&>:has(img)]:max-w-none md:[&>:has(img)]:my-10 [&_img]:h-auto [&_img]:w-full [&_img]:rounded-xl">
        <CustomMDX source={content} components={{ img: ArticleImage }} />
      </div>
    </article>
  );
}
