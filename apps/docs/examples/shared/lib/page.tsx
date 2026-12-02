import path from "node:path";
import { createContext, useContext } from "react";

export const PageContext = createContext<{ dir: string; style?: string }>({
  dir: "",
});

export function useStyle() {
  return useContext(PageContext).style;
}

// Links name the page they point to; the href is relative to wherever the
// current page renders, in the same style when the target comes in styles.
export function usePageHref() {
  const { dir, style } = useContext(PageContext);
  return (page: string, styled = true) =>
    path.posix.relative(
      dir,
      `${styled && style ? `${style}/` : ""}${page}.html`,
    );
}
