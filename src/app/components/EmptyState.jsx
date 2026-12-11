"use client";

import { Feather } from "lucide-react";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center text-center px-4 py-10 select-none">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#333] bg-[#191919]">
        <Feather size={18} className="text-[#d97757]" />
      </div>
      <h1 className="mt-6 font-serif-display text-2xl font-normal tracking-tight text-[#efecea] md:text-[28px]">
        Ask anything. We don&apos;t judge.
      </h1>
      <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-[#a3a3a0]">
        No login · No signup · Free · No logs · Anonymous
      </p>
      <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.25em] text-[#6f6f6c]">
        Powered by GPT-OSS 120B
      </p>
    </div>
  );
}