"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "../lib/utils";

const FONT_SIZE_OPTIONS = ["small", "medium", "large"];

function Toggle({ checked, onToggle, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "relative w-11 h-6 shrink-0 rounded-full transition-colors",
        checked ? "bg-[#d97757]" : "bg-[#333]"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform",
          checked ? "translate-x-5 bg-[#141414]" : "translate-x-0 bg-[#8a8a86]"
        )}
      />
    </button>
  );
}

export function SettingsModal({
  open,
  onClose,
  streaming,
  onStreamingChange,
  animationsEnabled,
  onAnimationsChange,
  fontSize,
  onFontSizeChange,
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/70"
            onClick={onClose}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="w-full max-w-md rounded-2xl border border-[#2e2e2e] bg-[#151515] pointer-events-auto overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
                <h2 className="font-serif-display text-[17px] font-medium text-[#e8e8e4]">
                  Settings
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close settings"
                  className="h-8 w-8 flex items-center justify-center rounded-lg text-[#a3a3a0] hover:text-[#e8e8e4] hover:bg-[#1f1f1f] transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-4 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[14px] font-medium text-[#e8e8e4]">
                      Response Streaming
                    </p>
                    <p className="text-[12px] text-[#a3a3a0] mt-0.5">
                      Show response token-by-token as it streams
                    </p>
                  </div>
                  <Toggle
                    checked={streaming}
                    onToggle={onStreamingChange}
                    label="Response streaming"
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[14px] font-medium text-[#e8e8e4]">
                      Animations
                    </p>
                    <p className="text-[12px] text-[#a3a3a0] mt-0.5">
                      Grid scan background & page transitions
                    </p>
                  </div>
                  <Toggle
                    checked={animationsEnabled}
                    onToggle={onAnimationsChange}
                    label="Animations"
                  />
                </div>
                <div className="border-t border-[#262626]" />
                <div>
                  <p className="text-[14px] font-medium text-[#e8e8e4] mb-3">
                    Font Size
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {FONT_SIZE_OPTIONS.map((key) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => onFontSizeChange(key)}
                        className={cn(
                          "py-2 rounded-lg text-sm font-medium capitalize transition-colors",
                          fontSize === key
                            ? "bg-[#d97757] text-[#141414]"
                            : "bg-[#1f1f1f] text-[#a3a3a0] hover:bg-[#2a2a2a] hover:text-[#e8e8e4]"
                        )}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-[#262626]">
                <p className="text-[11px] font-mono text-[#6f6f6c] text-center">
                  Settings are saved automatically
                </p>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}