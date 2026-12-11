"use client";

import { cn } from "../lib/utils";

export function StatusBar({ mode, webAccess, isResponding, scanPhase, verification }) {
  const statusLabel = isResponding
    ? scanPhase === "typing"
      ? "streaming"
      : "waiting"
    : "idle";

  return (
    <div className="h-7 shrink-0 flex items-center gap-2 px-3 border-t border-[#262626] bg-[#131313] font-mono text-[11px] text-[#6f6f6c] select-none overflow-hidden whitespace-nowrap">
      <span>gpt-oss-120b</span>
      <span className="text-[#3a3a3a]">·</span>
      <span>{mode}</span>
      {mode === "chat" ? (
        <>
          <span className="text-[#3a3a3a]">·</span>
          <span>{`web:${webAccess ? "on" : "off"}`}</span>
        </>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            isResponding ? "bg-[#d97757] animate-pulse" : "bg-[#4a4a4a]"
          )}
        />
        <span className={isResponding ? "text-[#a3a3a0]" : undefined}>{statusLabel}</span>
        <span className="text-[#3a3a3a]">·</span>
        <span>{verification}</span>
      </div>
    </div>
  );
}