import { ArrowUp, Plus, Square } from "lucide-react";

export function PromptInput({
  id,
  placeholder,
  autoFocus,
  files,
}: {
  id: string;
  placeholder: string;
  autoFocus?: boolean;
  files?: boolean;
}) {
  return (
    <form className="w-full" data-prompt-input="">
      {files && <input type="file" aria-label="Files" multiple hidden />}
      <div className="input-group">
        {files && (
          <div
            className="input-group-addon input-group-addon-block-start flex-wrap"
            data-files=""
            hidden
          ></div>
        )}
        <textarea
          id={id}
          className="textarea scrollbar scrollbar-sm max-h-40 min-h-12 px-4 pt-3.5"
          name="message"
          aria-label="Message"
          placeholder={placeholder}
          rows={1}
          autoFocus={autoFocus}
        ></textarea>
        <div className="input-group-addon input-group-addon-block-end px-2.5 pb-2.5">
          {files && (
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm rounded-full"
              aria-label="Attach files"
              data-attach=""
            >
              <Plus />
            </button>
          )}
          <button
            type="submit"
            className="btn btn-icon btn-sm ms-auto rounded-full"
            aria-label="Send"
            disabled
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            className="btn btn-icon btn-sm ms-auto rounded-full"
            aria-label="Stop"
            data-stop=""
            hidden
          >
            <Square className="size-3 fill-current" />
          </button>
        </div>
      </div>
    </form>
  );
}
