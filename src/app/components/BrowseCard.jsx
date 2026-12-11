"use client";

import { cn } from "../lib/utils";

export function BrowseCard({ browse }) {
  return (
    <div className="mt-3 overflow-hidden rounded-md border border-neutral-700 bg-[#141414]">
      <div className="flex items-center gap-2 border-b border-neutral-800 px-3 py-2 font-mono text-[11px]">
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            browse.status === "DONE"
              ? "bg-neutral-200"
              : browse.status === "ASK_USER"
                ? "bg-neutral-400"
                : "bg-neutral-600"
          )}
        />
        <span className="font-medium text-neutral-300">{browse.status || "DONE"}</span>
        {browse.url && (
          <a
            href={browse.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto max-w-[70%] truncate text-neutral-400 underline hover:text-neutral-200 transition-colors"
          >
            {browse.url}
          </a>
        )}
      </div>
      {browse.screenshot && (
        <a
          href={browse.screenshot}
          target="_blank"
          rel="noopener noreferrer"
          title="Open the full screenshot"
        >
          <img
            src={browse.screenshot}
            alt="Screenshot of the page reached by the browser agent"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="max-h-[420px] w-full bg-black object-contain"
          />
        </a>
      )}
      {browse.status !== "DONE" && (
        <div className="border-t border-neutral-800 px-3 py-2 text-[11px] text-neutral-500">
          Send another instruction to continue this browser session.
        </div>
      )}
    </div>
  );
}
