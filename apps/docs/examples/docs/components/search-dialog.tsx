import { FileText, Search } from "lucide-react";
import { Script } from "@/examples/shared/components/script";
import { pages } from "../data/pages";

export function SearchDialog() {
  return (
    <>
      <button
        type="button"
        id="search-trigger"
        className="btn btn-outline text-muted-foreground max-sm:size-9 max-sm:px-0 sm:w-48 sm:justify-start sm:pe-2"
      >
        <Search className="sm:icon-start" />
        <span className="max-sm:sr-only">Search</span>
        <kbd className="kbd ms-auto max-sm:hidden">⌘K</kbd>
      </button>
      <dialog
        id="search"
        className="dialog command-dialog"
        data-sp-toggle="#search-trigger"
      >
        <div className="dialog-panel">
          <h2 className="dialog-title sr-only">Search the docs</h2>
          <p className="dialog-description sr-only">Type to find a page.</p>
          <div className="command">
            <div className="input-group">
              <input
                type="text"
                className="input"
                placeholder="Search the docs"
                aria-label="Search"
              />
              <span className="input-group-addon">
                <Search />
              </span>
            </div>
            <div className="command-list">
              <div className="command-empty">No pages found.</div>
              {Object.entries(pages).map(([label, names]) => (
                <div className="command-group" key={label}>
                  <div className="command-label">{label}</div>
                  {names.map((page) => (
                    <button
                      type="button"
                      className="command-item"
                      data-href="#"
                      key={page}
                    >
                      <FileText />
                      <span>{page}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </dialog>
      <Script src="docs/scripts/search.js" />
    </>
  );
}
