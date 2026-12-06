import type { TocItem } from "@/lib/toc";

function TocList({ items, first }: { items: TocItem[]; first?: boolean }) {
  return (
    <ul className="toc-list">
      {items.map((item, index) => (
        <li key={item.id}>
          <a href={`#${item.id}`} className={`toc-link${first && index === 0 ? " active" : ""}`}>
            {item.title}
          </a>
          {item.items.length > 0 && <TocList items={item.items} />}
        </li>
      ))}
    </ul>
  );
}

export function DocsToc({ items, className }: { items: TocItem[]; className: string }) {
  return (
    <nav className={`toc sticky top-22 ms-8 hidden max-h-[calc(100dvh-7rem)] w-56 shrink-0 self-start overflow-y-auto scrollbar-none ${className}`}>
      <p className="toc-title">On this page</p>
      <TocList items={[{ title: "Introduction", id: "introduction", items: [] }, ...items]} first />
    </nav>
  );
}
