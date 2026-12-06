import { expandExamples } from "@/lib/examples";
import { docsNav } from "@/lib/navigation";
import type { DocMetadata } from "@/lib/mdx";

const baseUrl = "https://startingpointui.com";

function navList(group: string) {
  const items = docsNav.find((entry) => entry.title === group)?.items ?? [];
  return items.map((item) => `- [${item.title}](${baseUrl}${item.href}.md)`).join("\n");
}

export function docToMarkdown(doc: { metadata: DocMetadata; content: string }) {
  const content = expandExamples(doc.content)
    .replace(/^```(\w+) .*$/gm, "```$1")
    .replace(/^<Callout>\n([\s\S]*?)\n<\/Callout>$/gm, (_, body: string) =>
      body
        .split("\n")
        .map((line) => `> ${line.trim()}`.trimEnd())
        .join("\n"),
    )
    .replace(/^<ComponentsList \/>$/gm, () => navList("Components"))
    .replace(/^<ResourcesList \/>$/gm, () => navList("Resources"))
    .replace(/^<ExamplesList group="([^"]+)" \/>$/gm, (_, group: string) => navList(group))
    .replace(/^<AvatarsList \/>\n/gm, "");

  return [`# ${doc.metadata.title}`, "", `> ${doc.metadata.description}`, "", content.trim(), ""].join("\n");
}
