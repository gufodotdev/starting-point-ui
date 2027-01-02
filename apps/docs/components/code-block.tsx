import { File } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { CodeBlockCommand } from "@/components/code-block-command";
import { PreviewBlock } from "@/components/preview-block";
import { commandVariants } from "@/lib/commands";

function LanguageIcon({ language }: { language?: string }) {
  switch (language) {
    case "css":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="fill-foreground">
          <path d="M0 0v20.16A3.84 3.84 0 0 0 3.84 24h16.32A3.84 3.84 0 0 0 24 20.16V3.84A3.84 3.84 0 0 0 20.16 0Zm14.256 13.08c1.56 0 2.28 1.08 2.304 2.64h-1.608c.024-.288-.048-.6-.144-.84-.096-.192-.288-.264-.552-.264-.456 0-.696.264-.696.84-.024.576.288.888.768 1.08.72.288 1.608.744 1.92 1.296q.432.648.432 1.656c0 1.608-.912 2.592-2.496 2.592-1.656 0-2.4-1.032-2.424-2.688h1.68c0 .792.264 1.176.792 1.176.264 0 .456-.072.552-.24.192-.312.24-1.176-.048-1.512-.312-.408-.912-.6-1.32-.816q-.828-.396-1.224-.936c-.24-.36-.36-.888-.36-1.536 0-1.44.936-2.472 2.424-2.448m5.4 0c1.584 0 2.304 1.08 2.328 2.64h-1.608c0-.288-.048-.6-.168-.84-.096-.192-.264-.264-.528-.264-.48 0-.72.264-.72.84s.288.888.792 1.08c.696.288 1.608.744 1.92 1.296.264.432.408.984.408 1.656.024 1.608-.888 2.592-2.472 2.592-1.68 0-2.424-1.056-2.448-2.688h1.68c0 .744.264 1.176.792 1.176.264 0 .456-.072.552-.24.216-.312.264-1.176-.048-1.512-.288-.408-.888-.6-1.32-.816-.552-.264-.96-.576-1.2-.936s-.36-.888-.36-1.536c-.024-1.44.912-2.472 2.4-2.448m-11.031.018c.711-.006 1.419.198 1.839.63.432.432.672 1.128.648 1.992H9.336c.024-.456-.096-.792-.432-.96-.312-.144-.768-.048-.888.24-.12.264-.192.576-.168.864v3.504c0 .744.264 1.128.768 1.128a.65.65 0 0 0 .552-.264c.168-.24.192-.552.168-.84h1.776c.096 1.632-.984 2.712-2.568 2.688-1.536 0-2.496-.864-2.472-2.472v-4.032c0-.816.24-1.44.696-1.848.432-.408 1.146-.624 1.857-.63" />
        </svg>
      );
    case "js":
    case "jsx":
    case "ts":
    case "tsx":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="fill-foreground">
          <path d="M1.125 0C.502 0 0 .502 0 1.125v21.75C0 23.498.502 24 1.125 24h21.75c.623 0 1.125-.502 1.125-1.125V1.125C24 .502 23.498 0 22.875 0zm17.363 9.75c.612 0 1.154.037 1.627.111a6.38 6.38 0 0 1 1.306.34v2.458a3.95 3.95 0 0 0-.643-.361 5.093 5.093 0 0 0-.717-.26 5.453 5.453 0 0 0-1.426-.2c-.3 0-.573.028-.819.086a2.1 2.1 0 0 0-.623.242c-.17.104-.3.229-.393.374a.888.888 0 0 0-.14.49c0 .196.053.373.156.529.104.156.252.304.443.444s.423.276.696.41c.273.135.582.274.926.416.47.197.892.407 1.266.628.374.222.695.473.963.753.268.279.472.598.614.957.142.359.214.776.214 1.253 0 .657-.125 1.21-.373 1.656a3.033 3.033 0 0 1-1.012 1.085 4.38 4.38 0 0 1-1.487.596c-.566.12-1.163.18-1.79.18a9.916 9.916 0 0 1-1.84-.164 5.544 5.544 0 0 1-1.512-.493v-2.63a5.033 5.033 0 0 0 3.237 1.2c.333 0 .624-.03.872-.09.249-.06.456-.144.623-.25.166-.108.29-.234.373-.38a1.023 1.023 0 0 0-.074-1.089 2.12 2.12 0 0 0-.537-.5 5.597 5.597 0 0 0-.807-.444 27.72 27.72 0 0 0-1.007-.436c-.918-.383-1.602-.852-2.053-1.405-.45-.553-.676-1.222-.676-2.005 0-.614.123-1.141.369-1.582.246-.441.58-.804 1.004-1.089a4.494 4.494 0 0 1 1.47-.629 7.536 7.536 0 0 1 1.77-.201zm-15.113.188h9.563v2.166H9.506v9.646H6.789v-9.646H3.375z" />
        </svg>
      );
    default:
      return <File />;
  }
}

interface BaseCodeBlockProps {
  children: React.ReactNode;
  code: string;
}

type CodeBlockProps = BaseCodeBlockProps &
  (
    | { header?: null; language?: string; title?: string }
    | { header: "preview"; heading?: string; frameId: string; frameDir?: string; framePreset?: string; frameH?: string }
  );

export function CodeBlock(props: CodeBlockProps) {
  const { children, code } = props;

  if (props.header === "preview") {
    return (
      <PreviewBlock
        code={code}
        heading={props.heading}
        frameId={props.frameId}
        frameDir={props.frameDir}
        framePreset={props.framePreset}
        frameH={props.frameH}
      >
        {children}
      </PreviewBlock>
    );
  }

  const { language, title } = props;
  const commands = language === "bash" ? commandVariants(code) : null;

  return (
    <figure className="not-typeset relative rounded-xl border bg-code p-1 text-sm/[1.75]">
      {commands ? (
        <CodeBlockCommand commands={commands} />
      ) : (
        <>
          {title && (
            <figcaption className="flex h-8 items-center gap-2 ps-3 pe-9 font-mono text-[0.875em] text-muted-foreground [&_svg]:size-4 [&_svg]:opacity-70">
              <LanguageIcon language={language} />
              {title}
            </figcaption>
          )}
          <div className="relative overflow-hidden rounded-lg border bg-background">
            <pre className="scrollbar-none overflow-x-auto overscroll-x-contain px-4 py-3.5 outline-none has-[[data-highlighted-line]]:px-0 has-[[data-line-numbers]]:px-0">
              {children}
            </pre>
          </div>
          <CopyButton
            code={code}
            classes="btn btn-ghost btn-sm btn-icon absolute z-10 size-7 rounded-md text-muted-foreground [&_svg]:size-3.5"
            className={title ? "top-1.5 right-1.5" : "top-3 right-3 bg-background"}
          />
        </>
      )}
    </figure>
  );
}
