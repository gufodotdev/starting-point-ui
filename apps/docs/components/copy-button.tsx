"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  code: string | (() => string);
  className?: string;
  classes?: string;
}

export function CopyButton({
  code,
  className,
  classes = "btn btn-ghost btn-sm btn-icon text-muted-foreground",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(typeof code === "function" ? code() : code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${classes} cursor-pointer ${className ?? ""}`}
      aria-label={copied ? "Copied" : "Copy code"}
    >
      {copied ? <Check /> : <Copy />}
    </button>
  );
}
