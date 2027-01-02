import fs from "fs";
import path from "path";
import matter from "gray-matter";

// Articles are read from disk, which Turbopack doesn't watch. Importing them makes edits show up live.
import.meta.glob("/content/articles/*.md", { query: "?raw" });

export type Article = {
  slug: string;
  title: string;
  description: string;
  date: Date;
  cover: string;
  tags: string[];
  content: string;
};

export const baseUrl = "https://startingpointui.com";
const directory = path.join(process.cwd(), "content", "articles");

export function getArticleFile(slug: string): string {
  return path.join(directory, `${slug}.md`);
}

export function getArticles(): Article[] {
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const slug = file.slice(0, -3);
      const { data, content } = matter(fs.readFileSync(getArticleFile(slug), "utf-8"));
      return { slug, ...data, content: content.trim() } as Article;
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function getArticle(slug: string): Article | undefined {
  return getArticles().find((article) => article.slug === slug);
}

export function coverImage(slug: string): string {
  return `/images/articles/${slug}/cover.webp`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

// The front matter is the one DEV reads, so an article can be pasted there.
export function articleToMarkdown({ slug, title, description, tags, content }: Article): string {
  return [
    "---",
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    `tags: ${tags.join(", ")}`,
    `canonical_url: ${baseUrl}/articles/${slug}`,
    "---",
    "",
    content.replaceAll("](/", `](${baseUrl}/`),
    "",
  ].join("\n");
}
