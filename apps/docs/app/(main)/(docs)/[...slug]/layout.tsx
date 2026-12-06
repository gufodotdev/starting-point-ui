import { DocsToc } from "@/components/docs-toc";
import { getDocBySlug } from "@/lib/mdx";
import { getToc } from "@/lib/toc";

export default async function DocSectionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);
  const width = doc?.metadata.layout ?? (slug[0] === "examples" ? "wide" : slug[0] === "components" ? "component" : "guide");

  return (
    <div className="flex items-start px-4 pt-16 pb-24 lg:px-8 2xl:pt-20">
      <article
        id="content"
        className={`docs-prose mx-auto w-full min-w-0 ${{ guide: "max-w-180", component: "max-w-304", wide: "max-w-376" }[width]}`}
      >
        {children}
      </article>
      {width !== "wide" && (
        <DocsToc items={doc ? getToc(doc.content) : []} className={width === "guide" ? "xl:flex" : "2xl:flex"} />
      )}
    </div>
  );
}
