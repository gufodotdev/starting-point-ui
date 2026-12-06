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

export function TocSidebar({ items }: { items: TocItem[] }) {
  return (
    <aside className="sticky top-[calc(var(--navbar-height)+1px)] z-30 ml-auto hidden h-[90svh] w-(--sidebar-width) shrink-0 flex-col gap-4 overflow-hidden overscroll-none pb-8 min-[1880px]:flex">
      <div className="h-(--top-spacing) shrink-0" />
      <div className="scrollbar-none flex flex-col gap-8 overflow-y-auto px-8">
        <nav className="toc pt-4">
          <p className="toc-title">On This Page</p>
          <TocList items={[{ title: "Introduction", id: "introduction", items: [] }, ...items]} first />
        </nav>
      </div>
    </aside>
  );
}
