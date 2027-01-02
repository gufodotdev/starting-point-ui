import type { MetadataRoute } from "next";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { getArticleFile, getArticles } from "@/lib/articles";
import { getAllDocSlugs, getDocsDirectory } from "@/lib/mdx";

function git(...args: string[]): string {
  try {
    return execFileSync("git", args, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

// A shallow clone only knows the deploy commit, which would date every page
// alike. Then, as without git, lastmod is left out rather than faked.
const hasHistory = git("rev-parse", "--is-shallow-repository") === "false";

function lastCommitDate(file?: string): Date | undefined {
  if (!hasHistory) return undefined;
  const out = git("log", "-1", "--format=%cI", ...(file ? ["--", file] : []));
  return out ? new Date(out) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://startingpointui.com";
  const docsDir = getDocsDirectory();

  const docUrls = (await getAllDocSlugs()).map((slug) => {
    const file = path.join(docsDir, ...slug) + ".mdx";
    return {
      url: `${baseUrl}/${slug.join("/")}`,
      lastModified: lastCommitDate(file),
      changeFrequency: "weekly" as const,
      priority: 1,
    };
  });

  const articles = getArticles().map(({ slug }) => ({
    url: `${baseUrl}/articles/${slug}`,
    lastModified: lastCommitDate(getArticleFile(slug)),
    changeFrequency: "monthly" as const,
    priority: 1,
  }));

  return [
    {
      url: baseUrl,
      lastModified: lastCommitDate(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${baseUrl}/articles`,
      lastModified: lastCommitDate(path.join(process.cwd(), "content", "articles")),
      changeFrequency: "monthly",
      priority: 1,
    },
    ...articles,
    ...docUrls,
  ];
}
