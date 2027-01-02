import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { coverImage, formatDate, getArticles } from "@/lib/articles";

const title = "Articles";
const description = "Guides and free templates for Tailwind CSS.";
const image = `/og?title=${encodeURIComponent(title)}&description=${encodeURIComponent(description)}`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/articles" },
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "Starting Point UI",
    locale: "en_US",
    url: "/articles",
    images: [{ url: image, width: 1200, height: 630, alt: title }],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function ArticlesPage() {
  return (
    <div className="container max-w-5xl pt-12 pb-20 md:pt-20 md:pb-32">
      <h1 className="text-center text-4xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-center text-lg text-balance text-muted-foreground">{description}</p>
      <div className="mt-10 grid gap-x-8 gap-y-12 md:mt-14 md:grid-cols-2">
        {getArticles().map((article, index) => (
          <Link key={article.slug} href={`/articles/${article.slug}`} className="group md:only:col-span-2 md:only:mx-auto md:only:w-[calc(50%-1rem)]">
            <Image
              src={coverImage(article.slug)}
              alt=""
              width={1920}
              height={1200}
              quality={90}
              sizes="(min-width: 1024px) 464px, (min-width: 768px) 50vw, 100vw"
              preload={index < 2}
              className="w-full rounded-xl"
            />
            <time dateTime={article.date.toISOString().slice(0, 10)} className="mt-5 block text-sm text-muted-foreground">
              {formatDate(article.date)}
            </time>
            <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-balance underline-offset-4 group-hover:underline">{article.title}</h2>
            <p className="mt-2 text-balance text-muted-foreground">{article.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
