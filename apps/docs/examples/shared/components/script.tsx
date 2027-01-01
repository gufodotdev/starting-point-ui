import { readFileSync } from "node:fs";
import path from "node:path";

/** Puts a script on the page, like `shared/scripts/password-toggle.js`. */
export function Script({ src }: { src: string }) {
  const code = readFileSync(path.resolve("examples", src), "utf8");
  return <script dangerouslySetInnerHTML={{ __html: `\n${code}` }} />;
}
