"use client";

import { useEffect, useRef } from "react";
import { MessageCircle, Globe, Bot, Search, RotateCcw, ArrowUp } from "lucide-react";
import { cn } from "../lib/utils";

export function Composer({
  value,
  onChange,
  onSend,
  isResponding,
  gateInput,
  mode,
  onModeChange,
  webAccess,
  onToggleWeb,
  browseSessionId,
  onResetBrowse,
  verificationSlot,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [value]);

  const canSend = !isResponding && !gateInput && value.trim();

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-3 pt-2 shrink-0">
      <div className="rounded-2xl border border-[#2e2e2e] bg-[#171717] shadow-[0_0_0_1px_rgba(0,0,0,0.3)] focus-within:border-[#d97757]/60 transition-colors">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={gateInput}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={
            gateInput
              ? "Complete verification below to start chatting..."
              : mode === "browse"
                ? "Tell the browser what to do (e.g. open example.com)..."
                : mode === "agent"
                  ? "Give the agent a coding task (e.g. create hello.py and run it)..."
                  : "Message GPT-OSS..."
          }
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-1 font-sans text-[15px] text-[#e8e8e4] placeholder-[#6f6f6c] focus:outline-none disabled:cursor-not-allowed"
        />
        <div className="flex items-center gap-2 px-2.5 pb-2.5">
          <div className="inline-flex items-center rounded-full border border-[#2e2e2e] bg-[#111111] p-0.5">
            {[
              { id: "chat", label: "Chat", Icon: MessageCircle },
              { id: "browse", label: "Browse", Icon: Globe },
              { id: "agent", label: "Agent", Icon: Bot },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onModeChange(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  mode === id
                    ? "bg-[#2a2a2a] text-[#e8e8e4]"
                    : "text-[#a3a3a0] hover:text-[#e8e8e4]"
                )}
              >
                <Icon size={12} />
                {label}
              </button>
            ))}
          </div>
          {mode === "chat" && (
            <button
              type="button"
              onClick={onToggleWeb}
              title={webAccess ? "Live web search is on" : "Live web search is off"}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono transition-colors",
                webAccess
                  ? "border-[#3a3a3a] bg-[#1f1f1f] text-[#e8e8e4]"
                  : "border-[#2e2e2e] text-[#6f6f6c] hover:text-[#a3a3a0]"
              )}
            >
              <Search size={12} />
              {`web:${webAccess ? "on" : "off"}`}
            </button>
          )}
          {mode === "browse" && (
            <button
              type="button"
              onClick={onResetBrowse}
              className="flex items-center gap-1 text-[11px] font-mono text-[#a3a3a0] hover:text-[#e8e8e4] transition-colors whitespace-nowrap"
            >
              <RotateCcw size={12} />
              {browseSessionId ? "New browser session" : "MultiOn cloud browser"}
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            aria-label="Send message"
            onClick={onSend}
            disabled={!canSend}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d97757] text-[#141414] transition-colors hover:bg-[#e08a6c] disabled:bg-[#242424] disabled:text-[#555]"
          >
            <ArrowUp size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>
      {verificationSlot && (
        <div className="mt-2 flex justify-center">{verificationSlot}</div>
      )}
    </div>
  );
}