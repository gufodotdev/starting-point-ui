import { notFound } from "next/navigation";
import { getExampleFiles, readExampleFile } from "@/lib/examples";

type Props = { params: Promise<{ category: string; style: string; page: string }> };

// The docs pass ?open=<trigger id> to show a page with its panel open. The panel
// takes focus, which would send the keys of someone reading the docs to it.
const openScript = `
  const trigger = document.getElementById(new URLSearchParams(location.search).get("open"));
  if (trigger) {
    const focused = window.frameElement && parent.document.activeElement;
    trigger.click();
    if (focused && focused !== window.frameElement) {
      // Safari scrolls the docs to a field that still has the focus in here.
      document.activeElement.blur();
      parent.focus();
      focused.focus({ preventScroll: true });
    }
  }
`;

export function generateStaticParams() {
  return getExampleFiles();
}

// A field in a dialog keeps it, as that only takes the focus once it opens.
const withoutAutofocus = (html: string) =>
  html.replace(/<dialog[\s\S]*?<\/dialog>|\sautofocus(="[^"]*")?/gi, (match) => (match.startsWith("<") ? match : ""));

export default async function ExampleFramePage({ params }: Props) {
  const { category, style, page } = await params;
  const html = readExampleFile(category, style, page.replace(/\.html$/, ""));
  if (html === null) notFound();

  return (
    <>
      <div
        data-no-scrollbar-gutter
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: withoutAutofocus(html) }}
      />
      <script type="module" src="/sp.js" />
      <script type="module" dangerouslySetInnerHTML={{ __html: openScript }} />
    </>
  );
}
