import { ChevronsUpDown, Library, Search, SquarePen } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "@/examples/shared/components/logo";

const history = {
  Today: [
    "Sign-ups in November",
    "Names for the new plan",
    "Reply to a supplier",
  ],
  Yesterday: [
    "Agenda for the team day",
    "Explain our refund policy",
    "Weekly report outline",
  ],
  "Last 7 days": [
    "Interview questions for a designer",
    "Compare three booking tools",
    "Shorten the onboarding email",
    "Budget for the spring fair",
  ],
};

function MenuButton({
  newChat,
  icon,
  children,
}: {
  newChat?: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sidebar-menu-item">
      <button
        type="button"
        className="sidebar-menu-button"
        data-new-chat={newChat ? "" : undefined}
      >
        {icon}
        <span>{children}</span>
      </button>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside
      className="sidebar"
      aria-label="Chats"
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
        <div className="sidebar-group">
          <nav className="sidebar-menu" aria-label="Main">
            <MenuButton newChat icon={<SquarePen />}>
              New chat
            </MenuButton>
            <MenuButton icon={<Search />}>Search chats</MenuButton>
            <MenuButton icon={<Library />}>Library</MenuButton>
          </nav>
        </div>
        {Object.entries(history).map(([label, chats]) => (
          <div className="sidebar-group" key={label}>
            <span className="sidebar-group-label">{label}</span>
            <nav className="sidebar-menu" aria-label={label}>
              {chats.map((chat, i) => {
                const active = label === "Today" && i === 0;
                return (
                  <div className="sidebar-menu-item" key={chat}>
                    <a
                      href="#"
                      className={`sidebar-menu-button${active ? " active" : ""}`}
                      aria-current={active ? "page" : undefined}
                    >
                      <span>{chat}</span>
                    </a>
                  </div>
                );
              })}
            </nav>
          </div>
        ))}
      </div>
      <footer className="sidebar-footer">
        <button
          type="button"
          id="user-trigger"
          className="sidebar-menu-button sidebar-menu-button-lg"
        >
          <span className="avatar size-8">
            <img
              className="avatar-image"
              src="https://images.unsplash.com/photo-1750390200282-bf7f669a9946?w=640&h=640&fit=facearea&facepad=3.2&auto=format&q=100"
              alt=""
            />
          </span>
          <span className="grid flex-1 text-start leading-tight">
            <span className="truncate font-medium">Leila Navarro</span>
            <span className="truncate text-xs">leila@example.com</span>
          </span>
          <ChevronsUpDown className="ms-auto" />
        </button>
        <div
          className="dropdown min-w-56"
          data-sp-toggle="#user-trigger"
          data-sp-placement="top-start"
        >
          <a href="#" className="dropdown-item">
            Account
          </a>
          <a href="#" className="dropdown-item">
            Billing
          </a>
          <a href="#" className="dropdown-item">
            Settings
          </a>
          <div className="dropdown-separator"></div>
          <a href="#" className="dropdown-item">
            Log out
          </a>
        </div>
      </footer>
    </aside>
  );
}
