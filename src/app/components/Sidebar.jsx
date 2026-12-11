"use client";

import { Plus, Trash2, MessageSquare, Settings } from "lucide-react";
import { FaLinkedin, FaTwitter, FaGithub } from "react-icons/fa";
import { cn } from "../lib/utils";
import { formatRelativeTime } from "../conversations";

export function Sidebar({
  open,
  conversations,
  activeId,
  disabled,
  onNewChat,
  onSelect,
  onDelete,
  onOpenSettings,
  onClose,
}) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          "w-[260px] shrink-0 flex-col border-r border-[#262626] bg-[#131313]",
          open ? "flex fixed inset-y-0 left-0 z-50 md:static" : "hidden"
        )}
      >
        <div className="p-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={onNewChat}
            className="w-full flex items-center gap-2 rounded-full border border-[#3a3a3a] px-3 py-2 text-[13px] font-medium text-[#e8e8e4] hover:border-[#555] hover:bg-[#1a1a1a] transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            <Plus size={15} />
            New chat
          </button>
        </div>

        <nav
          className={cn(
            "flex-1 overflow-y-auto px-2.5 py-1 space-y-0.5",
            disabled && "pointer-events-none opacity-50"
          )}
        >
          {conversations.length === 0 ? (
            <p className="px-2 py-2 font-sans text-[12px] text-[#6f6f6c]">
              No conversations yet
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelect(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    onSelect(c.id);
                  }
                }}
                className={cn(
                  "group flex items-center gap-2 rounded-xl px-2.5 py-2 cursor-pointer text-[13px] transition-colors",
                  c.id === activeId
                    ? "bg-[#1f1f1f] text-[#e8e8e4]"
                    : "text-[#a3a3a0] hover:bg-[#191919] hover:text-[#e8e8e4]"
                )}
              >
                <MessageSquare size={14} className="shrink-0 text-[#6f6f6c]" />
                <span className="flex-1 truncate">{c.title}</span>
                <span className="font-mono text-[10px] text-[#6f6f6c] shrink-0">
                  {formatRelativeTime(c.updatedAt)}
                </span>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(c.id);
                  }}
                  className="h-5 w-5 shrink-0 flex items-center justify-center rounded text-[#6f6f6c] hover:text-[#d97757] opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </nav>

        <div className="border-t border-[#262626] p-2.5 space-y-1">
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] text-[#a3a3a0] hover:bg-[#191919] hover:text-[#e8e8e4] transition-colors"
          >
            <Settings size={14} />
            Settings
          </button>
          <div className="flex items-center gap-4 px-2.5 pt-2">
            <a
              href="https://www.linkedin.com/in/ankitnayak-dev/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="text-[#6f6f6c] hover:text-[#e8e8e4] transition-colors"
            >
              <FaLinkedin size={15} />
            </a>
            <a
              href="https://x.com/AnkitNayak_dev"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter"
              className="text-[#6f6f6c] hover:text-[#e8e8e4] transition-colors"
            >
              <FaTwitter size={15} />
            </a>
            <a
              href="https://github.com/AnkitNayak-dev"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="text-[#6f6f6c] hover:text-[#e8e8e4] transition-colors"
            >
              <FaGithub size={15} />
            </a>
          </div>
        </div>
      </aside>
    </>
  );
}