"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "../lib/utils";

function argsSummary(name, args) {
  if (!args || typeof args !== "object") return "";
  switch (name) {
    case "write_file":
      return `${args.path || ""} (${args.content_chars ?? 0} chars)`;
    case "edit_file":
      return `${args.path || ""} (${args.old_chars ?? 0} → ${args.new_chars ?? 0} chars${args.replace_all ? ", all" : ""})`;
    case "run_command":
      return String(args.command || "");
    case "read_file":
    case "list_directory":
      return String(args.path || ".");
    case "search_files":
      return `${args.pattern || ""}${args.glob ? ` in ${args.glob}` : ""}${args.path ? ` @ ${args.path}` : ""}`;
    case "create_project":
      return `${args.name || ""}${args.workspace ? ` in ${args.workspace}` : ""}`;
    case "list_workspaces":
      return "";
    default:
      return Object.values(args).map(String).join(" ");
  }
}

export function AgentSteps({ agent }) {
  const [open, setOpen] = useState(agent.status === "running");
  const steps = Array.isArray(agent.steps) ? agent.steps : [];
  const failed = steps.some((s) => s.ok === false);

  return (
    <div className="mt-3 overflow-hidden rounded-md border border-neutral-700 bg-[#141414]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 border-b border-neutral-800 px-3 py-2 font-mono text-[11px] text-neutral-400 hover:text-neutral-200 transition-colors"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            agent.status === "running"
              ? "bg-neutral-300 animate-pulse"
              : agent.status === "error" || failed
                ? "bg-neutral-500"
                : "bg-neutral-200"
          )}
        />
        <span className="font-medium text-neutral-300">agent</span>
        <span className="text-neutral-600">·</span>
        <span>{`${steps.length} step${steps.length === 1 ? "" : "s"}`}</span>
        <span className="text-neutral-600">·</span>
        <span>{agent.status || "done"}</span>
      </button>
      {open && (
        <div className="divide-y divide-neutral-800/60">
          {steps.length === 0 && (
            <div className="px-3 py-2 font-mono text-[11px] text-neutral-600">
              waiting for the first tool call…
            </div>
          )}
          {steps.map((step, idx) => (
            <div key={idx} className="px-3 py-2 font-mono text-[11px]">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-1.5 w-1.5 shrink-0 rounded-full",
                    step.ok === undefined
                      ? "bg-neutral-400 animate-pulse"
                      : step.ok
                        ? "bg-neutral-200"
                        : "bg-neutral-600"
                  )}
                />
                <span className="font-medium text-neutral-300">{step.name}</span>
                <span className="truncate text-neutral-500">{argsSummary(step.name, step.args)}</span>
              </div>
              {step.summary && (
                <div className="mt-1 pl-3.5 text-neutral-500 whitespace-pre-wrap break-words">
                  {step.summary}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
