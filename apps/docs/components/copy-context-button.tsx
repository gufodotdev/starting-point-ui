"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyContextButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="btn btn-secondary btn-sm h-8 md:h-7 md:text-[0.8rem]"
    >
      {copied ? (
        <>
          <Check />
          Copied
        </>
      ) : (
        <>
          <Copy />
          Copy for AI
        </>
      )}
    </button>
  );
}
