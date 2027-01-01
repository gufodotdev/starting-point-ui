import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  FileText,
} from "lucide-react";
import { Script } from "@/examples/shared/components/script";
import { ChatGptIcon } from "./chatgpt-icon";
import { ClaudeIcon } from "./claude-icon";

export function PageActions() {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div className="btn-group max-sm:hidden">
        <button
          type="button"
          id="copy-page"
          className="group btn btn-secondary btn-sm"
        >
          <Copy className="icon-start group-data-copied:hidden" />
          <Check className="icon-start not-group-data-copied:hidden" />
          Copy page
        </button>
        <div className="btn-group-separator"></div>
        <button
          type="button"
          id="page-menu-trigger"
          className="btn btn-secondary btn-sm btn-icon"
          aria-label="More page actions"
        >
          <ChevronDown />
        </button>
      </div>
      <div
        className="dropdown"
        data-sp-toggle="#page-menu-trigger"
        data-sp-placement="bottom-end"
      >
        <a href="#" className="dropdown-item">
          <FileText />
          View as Markdown
        </a>
        <a href="#" className="dropdown-item">
          <ChatGptIcon />
          Open in ChatGPT
        </a>
        <a href="#" className="dropdown-item">
          <ClaudeIcon />
          Open in Claude
        </a>
      </div>
      <a
        href="#"
        className="btn btn-secondary btn-sm btn-icon"
        aria-label="Previous: Accept payments"
      >
        <ArrowLeft className="rtl:rotate-180" />
      </a>
      <a
        href="#"
        className="btn btn-secondary btn-sm btn-icon"
        aria-label="Next: Authentication"
      >
        <ArrowRight className="rtl:rotate-180" />
      </a>
      <Script src="docs/scripts/copy-page.js" />
    </div>
  );
}
