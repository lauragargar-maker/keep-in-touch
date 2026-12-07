"use client";

import { useState, useTransition } from "react";
import { draftMessageAction } from "@/app/actions";

/** "Idea de mensaje" (message idea): generates a draft (AI or template) to copy. Never sends anything. */
export function DraftButton({ personId }: { personId: string }) {
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div className={text !== null ? "w-full" : ""}>
      <button
        type="button"
        className="btn-ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await draftMessageAction(personId);
            setText(r.text);
            setCopied(false);
          })
        }
      >
        ✉ {pending ? "Pensando…" : text ? "Otra idea" : "Idea de mensaje"}
      </button>
      {text !== null && (
        <div className="mt-2 space-y-2">
          <label className="sr-only" htmlFor={`draft-${personId}`}>
            Borrador de mensaje
          </label>
          <textarea id={`draft-${personId}`} className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} />
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            }}
          >
            {copied ? "¡Copiado!" : "Copiar"}
          </button>
        </div>
      )}
    </div>
  );
}
