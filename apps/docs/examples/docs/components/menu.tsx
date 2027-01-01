import { current, pages } from "../data/pages";

export function Menu() {
  return Object.entries(pages).map(([label, names]) => (
    <div className="sidebar-group" key={label}>
      <span className="sidebar-group-label">{label}</span>
      <nav className="sidebar-menu" aria-label={label}>
        {names.map((page) => (
          <div className="sidebar-menu-item" key={page}>
            <a
              href="#"
              className={`sidebar-menu-button${page === current ? " active" : ""}`}
              aria-current={page === current ? "page" : undefined}
            >
              <span>{page}</span>
            </a>
          </div>
        ))}
      </nav>
    </div>
  ));
}
