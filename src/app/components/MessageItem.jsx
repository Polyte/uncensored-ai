"use client";

import { MarkdownRenderer } from "../MarkdownRenderer";
import { BrowseCard } from "./BrowseCard";
import { AgentSteps } from "./AgentSteps";

export function MessageItem({ msg, fontSize }) {
  if (msg.type === "user") {
    return (
      <div className="flex w-full justify-end">
        <div
          style={{ fontSize }}
          className="max-w-[85%] md:max-w-[75%] rounded-2xl rounded-br-md border border-[#333] bg-[#1e1e1e] px-4 py-2.5 text-[#e8e8e4] whitespace-pre-wrap break-words leading-relaxed"
        >
          {msg.text}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0">
      <div className="flex items-center gap-2 mb-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#d97757]/15">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3l1.8 5.6L19.5 10l-5.7 1.4L12 17l-1.8-5.6L4.5 10l5.7-1.4L12 3z"
              fill="#d97757"
            />
          </svg>
        </span>
        <span className="font-sans text-[11px] font-medium uppercase tracking-[0.15em] text-[#6f6f6c]">
          Uncensored AI
        </span>
      </div>
      <div style={{ fontSize }} className="text-[#d6d6d2] break-words leading-relaxed">
        <MarkdownRenderer content={msg.text} />
        {msg.agent && <AgentSteps agent={msg.agent} />}
        {msg.browse && <BrowseCard browse={msg.browse} />}
      </div>
    </div>
  );
}