import Link from "next/link";
import { MDXRemote, type MDXRemoteProps } from "next-mdx-remote/rsc";
import { docsNav } from "@/lib/navigation";
import { getDocBySlug } from "@/lib/mdx";
import { ExampleViewer } from "@/components/example-viewer";
import { highlightExample, readExampleFile } from "@/lib/examples";
import { CodeBlock } from "@/components/code-block";
import { Callout } from "@/components/callout";
import { AvatarsList } from "@/components/avatars-list";
import { codeThemeDark, codeThemeLight } from "@/lib/code-theme";
import {
  alignFromMeta,
  dirFromMeta,
  exampleId,
  hFromMeta,
  isPreviewMeta,
  openFromMeta,
  presetFromMeta,
} from "@/lib/examples-registry";
import rehypeSlug from "rehype-slug";
import rehypePrettyCode from "rehype-pretty-code";
import remarkGfm from "remark-gfm";
import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const prettyCodeOptions = {
  theme: {
    dark: codeThemeDark,
    light: codeThemeLight,
  },
  keepBackground: false,
  // The default WASM regex engine takes seconds on a large example, the
  // JavaScript engine milliseconds, with the same output.
  getHighlighter: (options: Parameters<typeof createHighlighter>[0]) =>
    createHighlighter({ ...options, engine: createJavaScriptRegexEngine() }),
  transformers: [
    {
      // @ts-expect-error - rehype-pretty-code transformer type
      pre(node) {
        // @ts-expect-error - this context from transformer
        const meta = this.options.meta?.__raw ?? "";

        // @ts-expect-error - this context from transformer
        const source: string = this.source;
        node.properties["data-code"] = source;

        if (isPreviewMeta(meta)) {
          node.properties["data-preview"] = "true";
          node.properties["data-frame-id"] = exampleId(
            source,
            presetFromMeta(meta),
            openFromMeta(meta),
            dirFromMeta(meta),
            alignFromMeta(meta),
            hFromMeta(meta),
          );
          node.properties["data-frame-preset"] = presetFromMeta(meta);
          const h = hFromMeta(meta);
          if (h) node.properties["data-frame-h"] = h;
          const dir = dirFromMeta(meta);
          if (dir) node.properties["data-frame-dir"] = dir;
        }

        const headingMatch = meta.match(/heading="([^"]+)"/);
        if (headingMatch) {
          node.properties["data-heading"] = headingMatch[1];
        }

        const labelMatch = meta.match(/label="([^"]+)"/);
        if (labelMatch) {
          node.properties["data-label"] = labelMatch[1];
        }
      },
    },
  ],
};

async function NavGroupList({
  group,
  transformBlurb,
}: {
  group: string;
  transformBlurb?: (blurb: string) => string;
}) {
  const items = docsNav.find((entry) => entry.title === group)?.items ?? [];
  const docs = await Promise.all(
    items.map((item) => getDocBySlug(item.href.slice(1).split("/"))),
  );
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item, index) => {
        const raw = docs[index]?.metadata.description.split(". ").slice(1).join(". ") ?? "";
        const blurb = transformBlurb ? transformBlurb(raw) : raw;
        return (
          <Link
            key={item.href}
            href={item.href}
            className="card card-sm transition-colors hover:bg-accent/50"
          >
            <div className="card-header">
              <h3 className="card-title">{item.title}</h3>
              {blurb && <p className="card-description line-clamp-2">{blurb}</p>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function dropUseIt(blurb: string) {
  return blurb.replace(/^Use it to /, "").replace(/^./, (c) => c.toUpperCase());
}

function ComponentsList() {
  return <NavGroupList group="Components" transformBlurb={dropUseIt} />;
}

function ExamplesList({ group }: { group: string }) {
  return <NavGroupList group={group} transformBlurb={dropUseIt} />;
}

async function Example({ category, style, page, height }: { category: string; style: string; page: string; height?: string }) {
  const code = readExampleFile(category, style, page);
  if (code === null) throw new Error(`Missing example ${category}/${style}/${page}, run npm run examples`);
  return (
    <ExampleViewer
      category={category}
      style={style}
      page={{ slug: page, name: page.replaceAll("-", " "), height: height ? Number(height) : undefined }}
      code={code}
      html={await highlightExample(code)}
    />
  );
}

function ResourcesList() {
  return <NavGroupList group="Resources" />;
}

const components = {
  Callout,
  ComponentsList,
  Example,
  ExamplesList,
  ResourcesList,
  AvatarsList,
  h2: ({ children, ...props }: React.ComponentProps<"h2">) => (
    <h2
      className="mt-10 lg:mt-12 first:mt-0 scroll-mt-18 text-xl font-medium tracking-tight [&+h3]:mt-6! [&+p]:mt-4!"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }: React.ComponentProps<"h3">) => (
    <h3
      className="mt-12 scroll-mt-18 text-lg font-medium tracking-tight [&+p]:mt-4!"
      {...props}
    >
      {children}
    </h3>
  ),
  h4: ({ children, ...props }: React.ComponentProps<"h4">) => (
    <h4
      className="mt-8 scroll-mt-18 text-base font-medium tracking-tight"
      {...props}
    >
      {children}
    </h4>
  ),
  p: ({ children }: React.ComponentProps<"p">) => (
    <p className="max-w-3xl leading-relaxed not-first:mt-6">{children}</p>
  ),
  a: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a className="font-medium underline underline-offset-4" {...props}>
      {children}
    </a>
  ),
  strong: ({ children }: React.ComponentProps<"strong">) => (
    <strong className="font-medium">{children}</strong>
  ),
  blockquote: ({ children }: React.ComponentProps<"blockquote">) => (
    <blockquote className="mt-6 border-l-2 pl-6 italic">{children}</blockquote>
  ),
  ul: ({ children }: React.ComponentProps<"ul">) => (
    <ul className="my-6 ml-6 list-disc">{children}</ul>
  ),
  ol: ({ children }: React.ComponentProps<"ol">) => (
    <ol className="my-6 ml-6 list-decimal">{children}</ol>
  ),
  li: ({ children }: React.ComponentProps<"li">) => (
    <li className="mt-2">{children}</li>
  ),
  hr: () => <hr className="my-4 md:my-8" />,
  code: ({
    children,
    ...props
  }: React.ComponentProps<"code"> & {
    "data-theme"?: string;
    "data-language"?: string;
  }) => {
    const isCodeBlock = "data-theme" in props || "data-language" in props;
    if (isCodeBlock) {
      return <code {...props}>{children}</code>;
    }
    return (
      <code className="relative rounded-md bg-muted px-[0.3rem] py-[0.2rem] font-mono text-[0.8rem] break-words outline-none">
        {children}
      </code>
    );
  },
  pre: ({
    children,
    "data-code": code = "",
    "data-preview": preview,
    "data-label": label,
    "data-heading": heading,
    "data-frame-id": frameId,
    "data-frame-dir": frameDir,
    "data-frame-preset": framePreset,
    "data-frame-h": frameH,
  }: React.ComponentProps<"pre"> & {
    "data-code"?: string;
    "data-preview"?: string;
    "data-label"?: string;
    "data-heading"?: string;
    "data-frame-id"?: string;
    "data-frame-dir"?: string;
    "data-frame-preset"?: string;
    "data-frame-h"?: string;
  }) => {
    if (preview === "true" && frameId) {
      return (
        <CodeBlock
          code={code}
          header="preview"
          heading={heading}
          frameId={frameId}
          frameDir={frameDir}
          framePreset={framePreset}
          frameH={frameH}
        >
          {children}
        </CodeBlock>
      );
    }
    if (label) {
      return (
        <CodeBlock code={code} header="label" label={label}>
          {children}
        </CodeBlock>
      );
    }
    return <CodeBlock code={code}>{children}</CodeBlock>;
  },
  table: ({ children }: React.ComponentProps<"table">) => (
    <div className="scrollbar-thin my-6 w-full overflow-y-auto rounded-xl border">
      <table className="relative w-full overflow-hidden border-none text-sm [&_tbody_tr:last-child]:border-b-0">
        {children}
      </table>
    </div>
  ),
  tr: ({ children }: React.ComponentProps<"tr">) => (
    <tr className="m-0 border-b">{children}</tr>
  ),
  th: ({ children }: React.ComponentProps<"th">) => (
    <th className="px-4 py-2 text-left font-bold">{children}</th>
  ),
  td: ({ children }: React.ComponentProps<"td">) => (
    <td className="px-4 py-2 text-left whitespace-nowrap">{children}</td>
  ),
};

type CustomMDXProps = Omit<MDXRemoteProps, "components"> & {
  components?: Partial<typeof components>;
};

export function CustomMDX(props: CustomMDXProps) {
  return (
    <MDXRemote
      {...props}
      components={{ ...components, ...(props.components || {}) }}
      options={{
        mdxOptions: {
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeSlug, [rehypePrettyCode, prettyCodeOptions]],
        },
      }}
    />
  );
}
