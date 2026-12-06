"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import tocbot from "tocbot";

export function TableOfContents() {
  const pathname = usePathname();

  useEffect(() => {
    tocbot.init({
      tocSelector: ".docs-toc",
      listClass: "docs-toc-list",
      listItemClass: "docs-toc-list-item",
      linkClass: "docs-toc-link",
      contentSelector: "#content",
      headingSelector: "#introduction, #content > h2, #content > h3",
      headingsOffset: 72,
      scrollSmoothOffset: -72,
      collapseDepth: 6,
      headingObjectCallback: (obj, node) => {
        if (node.tagName === "H1") {
          (obj as { textContent: string }).textContent = "Introduction";
          (obj as { headingLevel: number }).headingLevel = 2;
        }
        return obj;
      },
    });

    return () => tocbot.destroy();
  }, [pathname]);

  return <nav className="docs-toc min-w-0" aria-label="Table of contents" />;
}
