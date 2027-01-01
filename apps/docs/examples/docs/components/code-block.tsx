import type { CSSProperties } from "react";
import { createHighlighterCoreSync } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import bash from "shiki/langs/bash.mjs";
import javascript from "shiki/langs/javascript.mjs";
import json from "shiki/langs/json.mjs";
import dark from "shiki/themes/github-dark.mjs";
import light from "shiki/themes/github-light.mjs";
import { Check, Copy } from "lucide-react";

const highlighter = createHighlighterCoreSync({
  langs: [bash, javascript, json],
  themes: [light, dark],
  engine: createJavaScriptRegexEngine(),
});

export function CodeBlock({
  title,
  lang,
  children,
}: {
  title: string;
  lang: "bash" | "javascript" | "json";
  children: string;
}) {
  const { tokens } = highlighter.codeToTokens(children.trim(), {
    lang,
    themes: { light: "github-light", dark: "github-dark" },
    cssVariablePrefix: "--shiki-",
    defaultColor: false,
  });

  return (
    <div className="code-block">
      <div className="code-block-header">
        <div className="code-block-title">{title}</div>
        <div className="code-block-actions">
          <button
            type="button"
            className="code-block-copy btn btn-ghost btn-icon"
            aria-label="Copy"
          >
            <Copy />
            <Check />
          </button>
        </div>
      </div>
      <pre
        className="code-block-content [&_span]:text-(color:--shiki-light) dark:[&_span]:text-(color:--shiki-dark)"
        tabIndex={0}
      >
        <code>
          {tokens.map((line, i) => [
            i > 0 && "\n",
            ...line.map((token, j) =>
              token.content.trim() ? (
                <span
                  key={`${i}-${j}`}
                  style={token.htmlStyle as CSSProperties}
                >
                  {token.content}
                </span>
              ) : (
                token.content
              )),
          ])}
        </code>
      </pre>
    </div>
  );
}
