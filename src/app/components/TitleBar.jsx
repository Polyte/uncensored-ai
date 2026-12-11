"use client";

import { PanelLeft, PanelLeftClose, Settings } from "lucide-react";
import Link from "next/link";

export function TitleBar({ title, sidebarOpen, onToggleSidebar, onOpenSettings }) {
  return (
    <div className="h-11 shrink-0 flex items-center gap-3 px-3 border-b border-[#262626] bg-[#141414] select-none">
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]/70" />
        <span className="h-3 w-3 rounded-full bg-[#febc2e]/70" />
        <span className="h-3 w-3 rounded-full bg-[#28c840]/70" />
      </div>

      <Link
        href="/"
        className="font-serif-display text-[14px] font-medium tracking-tight text-[#e8e8e4] whitespace-nowrap transition-colors hover:text-[#d97757]"
      >
        Uncensored AI
      </Link>

      {title ? (
        <>
          <span className="text-[#3a3a3a]">/</span>
          <span className="font-sans text-[12.5px] text-[#a3a3a0] truncate max-w-[40vw] md:max-w-[300px]">
            {title}
          </span>
        </>
      ) : null}

      <div className="flex-1" />

      <button
        type="button"
        onClick={onToggleSidebar}
        title="Toggle sidebar"
        aria-label="Toggle sidebar"
        className="h-8 w-8 rounded-lg flex items-center justify-center text-[#a3a3a0] hover:text-[#e8e8e4] hover:bg-[#1e1e1e] transition-colors"
      >
        {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
      </button>

      <button
        type="button"
        onClick={onOpenSettings}
        title="Settings"
        aria-label="Settings"
        className="h-8 w-8 rounded-lg flex items-center justify-center text-[#a3a3a0] hover:text-[#e8e8e4] hover:bg-[#1e1e1e] transition-colors"
      >
        <Settings size={16} />
      </button>
    </div>
  );
}