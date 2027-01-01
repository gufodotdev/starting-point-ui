import { ChevronRight, PanelLeft } from "lucide-react";
import { Logo } from "@/examples/shared/components/logo";
import { Article } from "../../components/article";
import { Menu } from "../../components/menu";
import { Pager } from "../../components/pager";
import { SearchDialog } from "../../components/search-dialog";
import { Toc } from "../../components/toc";
import { current } from "../../data/pages";

export const title = "Webhooks";

export default function SidebarDocs() {
  return (
    <div className="sidebar-container">
      <aside
        className="sidebar border-e"
        aria-label="Docs"
        data-sp-toggle="#sidebar-trigger"
      >
        <header className="sidebar-header">
          <a
            href="#"
            className="flex h-10 w-fit items-center gap-2 px-2 font-medium"
          >
            <Logo className="h-5" />
            Keystone
          </a>
        </header>
        <div className="sidebar-content">
          <Menu />
        </div>
      </aside>
      <main className="sidebar-page">
        <header className="sticky top-0 z-5 flex h-14 items-center gap-2 border-b bg-background px-3">
          <button
            type="button"
            id="sidebar-trigger"
            className="btn btn-ghost btn-icon"
            aria-label="Toggle sidebar"
          >
            <PanelLeft />
          </button>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href="#" className="breadcrumb-item max-sm:hidden">
              Guides
            </a>
            <span className="breadcrumb-separator max-sm:hidden">
              <ChevronRight className="rtl:rotate-180" />
            </span>
            <a href="#" className="breadcrumb-item active">
              {current}
            </a>
          </nav>
          <div className="ms-auto">
            <SearchDialog />
          </div>
        </header>
        <div className="flex gap-10 px-4 py-10 md:ps-8 lg:pe-3">
          <div className="mx-auto min-w-0 max-w-2xl flex-1 [&_:is(h2,h3)]:scroll-mt-20">
            <Article />
            <Pager />
          </div>
          <div className="sticky top-24 w-48 shrink-0 self-start max-lg:hidden">
            <Toc />
          </div>
        </div>
      </main>
    </div>
  );
}
