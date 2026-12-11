const STORAGE_KEY = "gptoss_conversations";
export const MAX_CONVERSATIONS = 50;

function deriveTitle(messages) {
  const first = messages.find((m) => m.type === "user");
  if (!first) return "New chat";
  const text = String(first.text).replace(/\s+/g, " ").trim();
  if (!text) return "New chat";
  return text.length > 48 ? `${text.slice(0, 48).trimEnd()}…` : text;
}

function sanitizeAgent(agent) {
  if (!agent || typeof agent !== "object") return null;
  const steps = (Array.isArray(agent.steps) ? agent.steps : []).slice(-24).map((s) => {
    const step = { name: String(s?.name || "").slice(0, 80) };
    if (s?.args && typeof s.args === "object") {
      const args = {};
      for (const [key, value] of Object.entries(s.args)) {
        args[String(key).slice(0, 40)] = typeof value === "string" ? value.slice(0, 200) : value;
      }
      step.args = args;
    }
    if (typeof s?.ok === "boolean") step.ok = s.ok;
    if (typeof s?.summary === "string") step.summary = s.summary.slice(0, 300);
    return step;
  });
  // A persisted "running" run can never resume after reload.
  const status = agent.status === "running" ? "interrupted" : String(agent.status || "done");
  return { status, steps };
}

function sanitizeMessages(messages) {
  return messages.map(({ type, text, rawText, browse, agent }) => {
    const m = { type, text: text || "" };
    if (rawText) m.rawText = rawText;
    if (browse) m.browse = browse;
    const cleanAgent = sanitizeAgent(agent);
    if (cleanAgent) m.agent = cleanAgent;
    return m;
  });
}

function isValidConversation(c) {
  return (
    c &&
    typeof c.id === "string" &&
    Array.isArray(c.messages) &&
    c.messages.every((m) => m && (m.type === "user" || m.type === "ai") && typeof m.text === "string")
  );
}

function evictOldest(conversations, protectedId, force = false) {
  if (!force && conversations.length <= MAX_CONVERSATIONS) return conversations;
  let oldestIdx = -1;
  for (let i = 0; i < conversations.length; i++) {
    if (conversations[i].id === protectedId) continue;
    if (oldestIdx === -1 || conversations[i].updatedAt < conversations[oldestIdx].updatedAt) {
      oldestIdx = i;
    }
  }
  if (oldestIdx === -1) return conversations;
  const next = [...conversations];
  next.splice(oldestIdx, 1);
  return next;
}

export function loadStore() {
  const empty = { activeId: null, conversations: [] };
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.conversations)) return empty;
    const conversations = parsed.conversations.filter(isValidConversation).map((c) => ({
      id: c.id,
      title: typeof c.title === "string" && c.title ? c.title : deriveTitle(c.messages),
      createdAt: Number(c.createdAt) || Date.now(),
      updatedAt: Number(c.updatedAt) || Date.now(),
      mode: c.mode === "browse" || c.mode === "agent" ? c.mode : "chat",
      messages: sanitizeMessages(c.messages),
    }));
    const activeId = conversations.some((c) => c.id === parsed.activeId) ? parsed.activeId : null;
    return { activeId, conversations };
  } catch {
    return empty;
  }
}

// Returns the conversations array actually persisted (may be evicted on quota).
// Never throws — persistence must not break the chat flow.
export function saveStore({ activeId, conversations }) {
  if (typeof window === "undefined") return conversations;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, activeId, conversations }));
    return conversations;
  } catch {
    const trimmed = evictOldest(conversations, activeId, true);
    if (trimmed === conversations) return conversations;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, activeId, conversations: trimmed }));
      return trimmed;
    } catch {
      return conversations;
    }
  }
}

export function upsertConversation(conversations, { id, messages, mode }) {
  const now = Date.now();
  const clean = sanitizeMessages(messages);
  const existing = conversations.find((c) => c.id === id);
  const record = {
    id,
    title: deriveTitle(clean),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
    mode: mode === "browse" || mode === "agent" ? mode : "chat",
    messages: clean,
  };
  const next = [record, ...conversations.filter((c) => c.id !== id)];
  return evictOldest(next, id);
}

export function removeConversation(conversations, id) {
  return conversations.filter((c) => c.id !== id);
}

export function formatRelativeTime(ts) {
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString();
}
