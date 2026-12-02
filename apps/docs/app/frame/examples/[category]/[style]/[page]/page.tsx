import { notFound } from "next/navigation";
import { getExampleFiles, readExampleFile } from "@/lib/examples";

type Props = { params: Promise<{ category: string; style: string; page: string }> };

export function generateStaticParams() {
  return getExampleFiles();
}

export default async function ExampleFramePage({ params }: Props) {
  const { category, style, page } = await params;
  const html = readExampleFile(category, style, page.replace(/\.html$/, ""));
  if (html === null) notFound();

  return (
    <>
      <div
        data-no-scrollbar-gutter
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: html.replace(/\sautofocus(="[^"]*")?/gi, "") }}
      />
      <script type="module" src="/sp.js" />
    </>
  );
}
