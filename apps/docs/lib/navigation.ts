export type NavItem = {
  title: string;
  href: string;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export const discordUrl = "https://discord.gg/EFqGKyQ3tQ";

export const mainNav: NavItem[] = [
  { title: "Documentation", href: "/guides/introduction" },
  { title: "Examples", href: "/examples" },
  { title: "Articles", href: "/articles" },
];

export const docsNav: NavGroup[] = [
  {
    title: "Getting Started",
    items: [
      { title: "Introduction", href: "/guides/introduction" },
      { title: "Installation", href: "/guides/installation" },
      { title: "Customization", href: "/guides/customization" },
      { title: "RTL", href: "/guides/rtl" },
      { title: "Inline Events", href: "/guides/inline-events" },
      { title: "Help", href: "/guides/help" },
      { title: "Changelog", href: "/changelog" },
      { title: "Discord", href: discordUrl },
    ],
  },
  {
    title: "Resources",
    items: [
      { title: "Avatars", href: "/resources/avatars" },
    ],
  },
  {
    title: "Components",
    items: [
      { title: "Accordion", href: "/components/accordion" },
      { title: "Action Bar", href: "/components/action-bar" },
      { title: "Alert", href: "/components/alert" },
      { title: "Attachment", href: "/components/attachment" },
      { title: "Avatar", href: "/components/avatar" },
      { title: "Badge", href: "/components/badge" },
      { title: "Brand", href: "/components/brand" },
      { title: "Breadcrumb", href: "/components/breadcrumb" },
      { title: "Bubble", href: "/components/bubble" },
      { title: "Button", href: "/components/button" },
      { title: "Button Group", href: "/components/button-group" },
      { title: "Calendar", href: "/components/calendar" },
      { title: "Card", href: "/components/card" },
      { title: "Carousel", href: "/components/carousel" },
      { title: "Chart", href: "/components/chart" },
      { title: "Checkbox", href: "/components/checkbox" },
      { title: "Code Block", href: "/components/code-block" },
      { title: "Collapsible", href: "/components/collapsible" },
      { title: "Combobox", href: "/components/combobox" },
      { title: "Command", href: "/components/command" },
      { title: "Context Menu", href: "/components/context-menu" },
      { title: "Date Picker", href: "/components/date-picker" },
      { title: "Dialog", href: "/components/dialog" },
      { title: "Drawer", href: "/components/drawer" },
      { title: "Dropdown", href: "/components/dropdown" },
      { title: "Empty", href: "/components/empty" },
      { title: "Field", href: "/components/field" },
      { title: "Forms", href: "/components/forms" },
      { title: "Input", href: "/components/input" },
      { title: "Input Group", href: "/components/input-group" },
      { title: "Input OTP", href: "/components/input-otp" },
      { title: "Item", href: "/components/item" },
      { title: "Kbd", href: "/components/kbd" },
      { title: "Label", href: "/components/label" },
      { title: "Marker", href: "/components/marker" },
      { title: "Message", href: "/components/message" },
      { title: "Message Scroller", href: "/components/message-scroller" },
      { title: "Navbar", href: "/components/navbar" },
      { title: "Pagination", href: "/components/pagination" },
      { title: "Popover", href: "/components/popover" },
      { title: "Progress", href: "/components/progress" },
      { title: "Questionnaire", href: "/components/questionnaire" },
      { title: "Radio Group", href: "/components/radio-group" },
      { title: "Resizable", href: "/components/resizable" },
      { title: "Scroll Fade", href: "/components/scroll-fade" },
      { title: "Scrollbar", href: "/components/scrollbar" },
      { title: "Select", href: "/components/select" },
      { title: "Separator", href: "/components/separator" },
      { title: "Sheet", href: "/components/sheet" },
      { title: "Shimmer", href: "/components/shimmer" },
      { title: "Sidebar", href: "/components/sidebar" },
      { title: "Skeleton", href: "/components/skeleton" },
      { title: "Slider", href: "/components/slider" },
      { title: "Switch", href: "/components/switch" },
      { title: "Table", href: "/components/table" },
      { title: "Table of Contents", href: "/components/toc" },
      { title: "Tabs", href: "/components/tabs" },
      { title: "Textarea", href: "/components/textarea" },
      { title: "Toast", href: "/components/toast" },
      { title: "Tooltip", href: "/components/tooltip" },
      { title: "Trace", href: "/components/trace" },
      { title: "Tray", href: "/components/tray" },
      { title: "Typeset", href: "/components/typeset" },
    ],
  },
  {
    title: "AI Examples",
    items: [
      { title: "Chain of Thought", href: "/examples/ai/chain-of-thought" },
      { title: "Checkpoint", href: "/examples/ai/checkpoint" },
      { title: "Confirmation", href: "/examples/ai/confirmation" },
      { title: "Context", href: "/examples/ai/context" },
      { title: "Failed Reply", href: "/examples/ai/failed-reply" },
      { title: "File Tree", href: "/examples/ai/file-tree" },
      { title: "Inline Citation", href: "/examples/ai/inline-citation" },
      { title: "Message with Actions", href: "/examples/ai/message-with-actions" },
      { title: "Model Selector", href: "/examples/ai/model-selector" },
      { title: "Plan", href: "/examples/ai/plan" },
      { title: "Prompt Input", href: "/examples/ai/prompt-input" },
      { title: "Queue", href: "/examples/ai/queue" },
      { title: "Reasoning", href: "/examples/ai/reasoning" },
      { title: "Sources", href: "/examples/ai/sources" },
      { title: "Stack Trace", href: "/examples/ai/stack-trace" },
      { title: "Subagent", href: "/examples/ai/subagent" },
      { title: "Suggestion", href: "/examples/ai/suggestion" },
      { title: "Task", href: "/examples/ai/task" },
      { title: "Terminal", href: "/examples/ai/terminal" },
      { title: "Test Results", href: "/examples/ai/test-results" },
      { title: "Tool", href: "/examples/ai/tool" },
    ],
  },
  {
    title: "Chat Examples",
    items: [
      { title: "AI Chat", href: "/examples/chat/ai-chat" },
    ],
  },
  {
    title: "Auth Examples",
    items: [
      { title: "Login", href: "/examples/auth/login" },
      { title: "Sign Up", href: "/examples/auth/sign-up" },
      { title: "Forgot Password", href: "/examples/auth/forgot-password" },
      { title: "Reset Password", href: "/examples/auth/reset-password" },
      { title: "Email Verification", href: "/examples/auth/email-verification" },
      { title: "Two-Factor", href: "/examples/auth/two-factor" },
      { title: "Two-Factor Setup", href: "/examples/auth/two-factor-setup" },
    ],
  },
  {
    title: "Content Examples",
    items: [
      { title: "Documentation", href: "/examples/content/documentation" },
    ],
  },
];

export function navItems(group: string, except?: string): NavItem[] {
  const items = docsNav.find((entry) => entry.title === group)?.items ?? [];
  return except ? items.filter((item) => !item.href.endsWith(`/${except}`)) : items;
}
