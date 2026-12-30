import type { ReactNode } from "react";
import {
  AgentMessage,
  Item,
  Logo,
  PromptInput,
  Scroller,
  Suggestions,
  Templates,
  Thought,
  UserMessage,
} from "../../components/chat";
import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  Copy,
  FileText,
  Library,
  PanelLeft,
  Search,
  Share,
  SquarePen,
} from "../../components/icons";
import { ChatScript } from "../../components/script";

export const title = "AI chat with a sidebar";

const history = {
  Today: ["Sign-ups in November", "Names for the new plan", "Reply to a supplier"],
  Yesterday: ["Agenda for the team day", "Explain our refund policy", "Weekly report outline"],
  "Last 7 days": [
    "Interview questions for a designer",
    "Compare three booking tools",
    "Shorten the onboarding email",
    "Budget for the spring fair",
  ],
};

function MenuButton({
  id,
  icon,
  children,
}: {
  id?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="sidebar-menu-item">
      <button
        type="button"
        className="sidebar-menu-button"
        data-new={id === "new" ? "" : undefined}
      >
        {icon}
        <span>{children}</span>
      </button>
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Chats" data-sp-toggle="#sidebar-trigger">
      <header className="sidebar-header">
        <a href="#" className="flex h-10 w-fit items-center gap-2 px-2 font-medium">
          <Logo className="h-5" />
          Keystone
        </a>
      </header>
      <div className="sidebar-content">
        <div className="sidebar-group">
          <nav className="sidebar-menu" aria-label="Main">
            <MenuButton id="new" icon={<SquarePen />}>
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
          <a href="#" className="dropdown-item">Account</a>
          <a href="#" className="dropdown-item">Billing</a>
          <a href="#" className="dropdown-item">Settings</a>
          <div className="dropdown-separator"></div>
          <a href="#" className="dropdown-item">Log out</a>
        </div>
      </footer>
    </aside>
  );
}

const models = [
  { value: "fast", name: "Fast", description: "Quick answers to everyday questions" },
  { value: "thinking", name: "Thinking", description: "Takes longer on hard questions" },
];

function Header() {
  return (
    <header className="flex h-14 shrink-0 items-center px-3">
      <button
        type="button"
        id="sidebar-trigger"
        className="btn btn-ghost btn-icon"
        aria-label="Toggle sidebar"
      >
        <PanelLeft />
      </button>
      <button type="button" id="model-trigger" className="btn btn-ghost px-2">
        Keystone
        <span className="font-normal text-muted-foreground" data-model="">
          Thinking
        </span>
        <ChevronDown className="text-muted-foreground" />
      </button>
      <div
        className="dropdown w-72"
        id="model-menu"
        data-sp-toggle="#model-trigger"
        data-sp-placement="bottom-start"
      >
        {models.map(({ value, name, description }) => (
          <div className="dropdown-item dropdown-item-radio" key={value}>
            <input
              type="radio"
              name="model"
              value={value}
              aria-label={name}
              defaultChecked={value === "thinking"}
            />
            <span className="grid gap-0.5">
              <span className="font-medium" data-name="">{name}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="ms-auto flex items-center gap-1">
        <button type="button" className="btn btn-ghost max-sm:hidden">
          <Share className="icon-start" />
          Share
        </button>
        <button
          type="button"
          id="new-chat"
          className="btn btn-ghost btn-icon"
          aria-label="New chat"
          data-new=""
        >
          <SquarePen />
        </button>
        <div className="tooltip" data-sp-toggle="#new-chat">New chat</div>
      </div>
    </header>
  );
}

const channels = [
  ["Search", "412", "+38%"],
  ["Newsletter", "186", "+4%"],
  ["Partners", "97", "−21%"],
];

function Conversation() {
  return (
    <Scroller className="mx-auto w-full max-w-3xl gap-8 px-4 py-6 md:px-6">
      <Item anchor>
        <UserMessage file={{ name: "sign-ups.csv", description: "CSV · 18 KB" }}>
          What stands out in our sign-ups this month?
        </UserMessage>
      </Item>
      <Item>
        <AgentMessage actions>
          <div className="trace">
            <Thought id="thought-1" title="Thought for 8 seconds">
              The file has one row per sign-up with a date and a channel. I will
              group the rows by channel and compare them with October.
            </Thought>
            <Thought id="read-1" title="Read sign-ups.csv" icon={<FileText />}>
              695 rows, from November 1 to November 30.
            </Thought>
          </div>
          <p>
            You had <strong className="font-medium">695 sign-ups</strong> in
            November, 16% more than in October. Almost all of the growth comes
            from search.
          </p>
          <div className="table-container">
            <table className="table">
              <thead className="table-header">
                <tr className="table-row">
                  <th scope="col" className="table-head ps-0">Channel</th>
                  <th scope="col" className="table-head text-end">Sign-ups</th>
                  <th scope="col" className="table-head pe-0 text-end">Since October</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {channels.map(([channel, count, change]) => (
                  <tr className="table-row" key={channel}>
                    <td className="table-cell ps-0">{channel}</td>
                    <td className="table-cell text-end tabular-nums">{count}</td>
                    <td className="table-cell pe-0 text-end tabular-nums">{change}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Two things are worth a closer look:</p>
          <ul className="flex list-disc flex-col gap-2 ps-5">
            <li>
              <strong className="font-medium">Search picked up on November 12.</strong>{" "}
              That is the day the new pricing page went live.
            </li>
            <li>
              <strong className="font-medium">Partners dropped after the first week.</strong>{" "}
              Two of the five partner links stopped sending people.
            </li>
          </ul>
        </AgentMessage>
      </Item>
      <Item anchor>
        <UserMessage>Write a short update for the team.</UserMessage>
      </Item>
      <Item>
        <AgentMessage actions>
          <p>Here is a draft you can post:</p>
          <blockquote className="border-s-2 ps-4">
            November brought in 695 sign-ups, 16% more than October. Search grew
            the most, right after we launched the new pricing page. Partner
            sign-ups fell, and we are checking two links that stopped working.
          </blockquote>
          <p>Do you want a version with the numbers per week?</p>
        </AgentMessage>
      </Item>
    </Scroller>
  );
}

export default function SidebarChat() {
  return (
    <div className="sidebar-container" id="chat">
      <Sidebar />
      <main className="sidebar-page flex h-dvh flex-col">
        <Header />
        <div className="relative min-h-0 flex-1">
          <Conversation />
          <div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 bg-background p-6"
            data-suggestions=""
            hidden
          >
            <h1 className="text-center text-2xl font-medium tracking-tight">
              What can I help you with?
            </h1>
            <Suggestions
              greeting
              className="max-w-lg justify-center"
              items={["Plan a team lunch", "Write a welcome email", "Explain a spreadsheet formula"]}
            />
          </div>
        </div>
        <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pt-2 md:px-6">
          <PromptInput id="message" placeholder="Ask anything" files />
          <p className="py-2 text-center text-xs text-muted-foreground">
            Keystone can make mistakes. Check important answers.
          </p>
        </div>
      </main>
      <Templates files actions>
        <template data-reply="Plan a team lunch">
          <p>Here is a simple plan for a lunch with ten people:</p>
          <ol className="flex list-decimal flex-col gap-2 ps-5">
            <li>Pick a day two weeks ahead and send the invite today.</li>
            <li>Ask about allergies in the invite, so you only ask once.</li>
            <li>Book a table for twelve. Two seats extra saves a phone call.</li>
          </ol>
          <p>Do you want me to write the invite?</p>
        </template>
        <template data-reply="Write a welcome email">
          <p>Here is a short one:</p>
          <blockquote className="border-s-2 ps-4">
            Hi and welcome! Your account is ready. Start by adding your first
            project, it takes about two minutes. Reply to this email if you get
            stuck, a real person will answer.
          </blockquote>
          <p>I can make it more formal, or add a list of first steps.</p>
        </template>
        <template data-reply="Explain a spreadsheet formula">
          <p>
            Sure. Paste the formula here and I will explain it step by step.
            This one adds up every paid order:
          </p>
          <div className="code-block">
            <div className="code-block-header">
              <div className="code-block-title">Formula</div>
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
            <pre className="code-block-content" tabIndex={0}>
              <code>=SUMIF(C2:C200, "Paid", D2:D200)</code>
            </pre>
          </div>
          <p>
            It looks for the word Paid in column C, and adds the amounts from
            column D on the same rows.
          </p>
        </template>
      </Templates>
      <ChatScript
        withActions
        withFiles
        withNew
        onNew={`        chat.querySelector(".sidebar .active")?.classList.remove("active");
        show([]);
        const sidebar = chat.querySelector(".sidebar");
        if (sidebar.matches(".show, .shown")) sidebar.addEventListener("sp-hidden", () => text.focus(), { once: true });
        sp.sidebar(sidebar).hide();
`}
        extra={`
    const models = document.getElementById("model-menu");
    models.addEventListener("click", (e) => {
      const item = e.target.closest(".dropdown-item");
      if (!item) return;
      chat.querySelector("[data-model]").textContent = item.querySelector("[data-name]").textContent;
      sp.dropdown(models).hide();
    });
`}
      />
    </div>
  );
}
