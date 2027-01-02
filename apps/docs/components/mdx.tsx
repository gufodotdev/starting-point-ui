import Link from "next/link";
import { slug } from "github-slugger";
import { MDXRemote, type MDXRemoteProps } from "next-mdx-remote/rsc";
import { navItems } from "@/lib/navigation";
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
  const items = navItems(group);
  const docs = await Promise.all(
    items.map((item) => getDocBySlug(item.href.slice(1).split("/"))),
  );
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

function shortTitle(title: string) {
  const short = title.replace(/^(Free )?Tailwind CSS /, "").toLowerCase();
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function dropUseIt(blurb: string) {
  return blurb.replace(/^Use (it|them) to /, "").replace(/^./, (c) => c.toUpperCase());
}

function dropLayouts(blurb: string) {
  return blurb.replace(/^Copy a responsive /, "").replace(/, in a simple, card or split layout/, "");
}

function ComponentsList() {
  return <NavGroupList group="Components" transformBlurb={dropUseIt} />;
}

function ExamplesList({ group }: { group: string }) {
  return <NavGroupList group={group} transformBlurb={(blurb) => dropUseIt(dropLayouts(blurb))} />;
}

async function RelatedExamples({ group, except }: { group: string; except: string }) {
  const items = navItems(group, except);
  const docs = await Promise.all(items.map((item) => getDocBySlug(item.href.slice(1).split("/"))));
  return (
    <ul>
      {items.map((item, index) => (
        <li key={item.href}>
          <Link href={item.href}>{shortTitle(docs[index]?.metadata.title ?? item.title)}</Link>
        </li>
      ))}
    </ul>
  );
}

async function Example({
  heading,
  category,
  style,
  page,
  height,
  open,
}: {
  heading: string;
  category: string;
  style: string;
  page: string;
  height?: string;
  open?: string;
}) {
  const code = readExampleFile(category, style, page);
  if (code === null) throw new Error(`Missing example ${category}/${style}/${page}, run npm run examples`);
  return (
    <ExampleViewer
      category={category}
      style={style}
      page={{ slug: page, name: page.replaceAll("-", " "), height: height ? Number(height) : undefined }}
      open={open}
      id={slug(heading)}
      heading={heading}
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
  RelatedExamples,
  ResourcesList,
  AvatarsList,
  h2: ({ children, ...props }: React.ComponentProps<"h2">) => (
    <h2
      className="scroll-mt-18"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }: React.ComponentProps<"h3">) => (
    <h3
      className="scroll-mt-18"
      {...props}
    >
      {children}
    </h3>
  ),
  h4: ({ children, ...props }: React.ComponentProps<"h4">) => (
    <h4
      className="scroll-mt-18"
      {...props}
    >
      {children}
    </h4>
  ),
  blockquote: ({ children }: React.ComponentProps<"blockquote">) => (
    <blockquote className="mt-6 border-l-2 pl-6 italic">{children}</blockquote>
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
    return <code>{children}</code>;
  },
  pre: ({
    children,
    "data-code": code = "",
    "data-language": language,
    "data-preview": preview,
    "data-label": label,
    "data-heading": heading,
    "data-frame-id": frameId,
    "data-frame-dir": frameDir,
    "data-frame-preset": framePreset,
    "data-frame-h": frameH,
  }: React.ComponentProps<"pre"> & {
    "data-code"?: string;
    "data-language"?: string;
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
    return (
      <CodeBlock code={code} language={language} title={label}>
        {children}
      </CodeBlock>
    );
  },
  table: (props: React.ComponentProps<"table">) => (
    <div className="docs-table scroll-fade-x scrollbar-none">
      <table {...props} />
    </div>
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
