import { Check, Copy, ThumbsDown, ThumbsUp } from "lucide-react";

export function MessageActions() {
  return (
    <div className="message-footer -ms-2 -mt-1 px-0">
      <button
        type="button"
        className="group btn btn-ghost btn-icon btn-sm"
        aria-label="Copy"
        data-copy=""
      >
        <Copy className="group-data-copied:hidden" />
        <Check className="hidden group-data-copied:block" />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm aria-pressed:[&>svg]:fill-current"
        aria-label="Good response"
        aria-pressed="false"
      >
        <ThumbsUp />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm aria-pressed:[&>svg]:fill-current"
        aria-label="Bad response"
        aria-pressed="false"
      >
        <ThumbsDown />
      </button>
    </div>
  );
}
