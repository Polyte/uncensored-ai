"use client";

import { MessageItem } from "./MessageItem";

export function ThreadPane({ messages, fontSize, isResponding, chatEndRef }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-6">
      <div className="w-full max-w-3xl mx-auto space-y-6">
        {messages.map((msg, idx) => (
          <MessageItem key={idx} msg={msg} fontSize={fontSize} />
        ))}
        {isResponding && messages[messages.length - 1]?.type === "user" && (
          <div className="flex items-center gap-1.5 py-3">
            <span className="w-2 h-2 bg-[#d97757] rounded-full animate-bounce [animation-delay:0ms]" />
            <span className="w-2 h-2 bg-[#d97757] rounded-full animate-bounce [animation-delay:150ms]" />
            <span className="w-2 h-2 bg-[#d97757] rounded-full animate-bounce [animation-delay:300ms]" />
          </div>
        )}
        <div ref={chatEndRef} />
      </div>
    </div>
  );
}