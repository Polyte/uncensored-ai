"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import { Turnstile } from "@marsidev/react-turnstile";
import { GridScan } from "../GridScan";
import { cn } from "../lib/utils";
import {
  loadStore,
  saveStore,
  upsertConversation,
  removeConversation,
} from "../conversations";
import { TitleBar } from "../components/TitleBar";
import { Sidebar } from "../components/Sidebar";
import { StatusBar } from "../components/StatusBar";
import { Composer } from "../components/Composer";
import { ThreadPane } from "../components/ThreadPane";
import { EmptyState } from "../components/EmptyState";
import { SettingsModal } from "../components/SettingsModal";

const FONT_SIZES = { small: "13px", medium: "15px", large: "17px" };
const SESSION_VERIFIED_KEY = "gptoss_turnstile_verified";

export default function Home() {
  const [userInput, setUserInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [userId, setUserId] = useState(null);
  const [isResponding, setIsResponding] = useState(false);
  const [scanPhase, setScanPhase] = useState("idle");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [mode, setMode] = useState("chat");
  const [browseSessionId, setBrowseSessionId] = useState(null);
  const [webAccess, setWebAccess] = useState(true);
  const turnstileRef = useRef(null);
  // Keep verification scoped to the current tab only.
  const isSessionVerified = useRef(false);

  // ─── Settings state ───
  const [showSettings, setShowSettings] = useState(false);
  const [streaming, setStreaming] = useState(true);
  const [animationsEnabled, setAnimationsEnabled] = useState(false);
  const [fontSize, setFontSize] = useState("medium");

  // ─── Conversation state ───
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const chatEndRef = useRef(null);
  const messagesRef = useRef([]);
  const activeIdRef = useRef(null);
  const modeRef = useRef("chat");
  const conversationsRef = useRef([]);
  const abortRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      let storedUserId = localStorage.getItem("userId");
      if (!storedUserId) {
        storedUserId = uuidv4();
        localStorage.setItem("userId", storedUserId);
      }
      setUserId(storedUserId);

      const verified = sessionStorage.getItem(SESSION_VERIFIED_KEY) === "1";
      isSessionVerified.current = verified;

      // Load saved settings
      const saved = localStorage.getItem("gptoss_settings");
      if (saved) {
        try {
          const s = JSON.parse(saved);
          if (s.streaming !== undefined) setStreaming(s.streaming);
          if (s.animationsEnabled !== undefined) setAnimationsEnabled(s.animationsEnabled);
          if (s.fontSize) setFontSize(s.fontSize);
          if (s.webAccess !== undefined) setWebAccess(s.webAccess);
        } catch { }
      }

      // Restore conversation history (frontend-only; browse session ids are
      // cookie-bound and intentionally never persisted).
      const store = loadStore();
      conversationsRef.current = store.conversations;
      setConversations(store.conversations);
      activeIdRef.current = store.activeId;
      setActiveId(store.activeId);
      const active = store.conversations.find((c) => c.id === store.activeId);
      if (active) {
        messagesRef.current = active.messages;
        setMessages(active.messages);
        const restoredMode = active.mode === "browse" || active.mode === "agent" ? active.mode : "chat";
        modeRef.current = restoredMode;
        setMode(restoredMode);
      }
      setSidebarOpen(window.innerWidth >= 768);
      setHydrated(true);
    }
  }, []);

  // Persist settings
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "gptoss_settings",
        JSON.stringify({ streaming, animationsEnabled, fontSize, webAccess })
      );
    }
  }, [streaming, animationsEnabled, fontSize, webAccess]);

  const persist = useCallback((id, msgs, mode) => {
    if (!id || !msgs.length) return;
    const next = upsertConversation(conversationsRef.current, {
      id,
      messages: msgs,
      mode,
    });
    const saved = saveStore({ activeId: id, conversations: next });
    conversationsRef.current = saved;
    setConversations(saved);
  }, []);

  // Flush partial state on refresh/close mid-stream, and abort any live agent run.
  useEffect(() => {
    const flush = () => {
      const id = activeIdRef.current;
      const msgs = messagesRef.current;
      if (!id || !msgs.length) return;
      const next = upsertConversation(conversationsRef.current, {
        id,
        messages: msgs,
        mode: modeRef.current,
      });
      saveStore({ activeId: id, conversations: next });
    };
    const abort = () => abortRef.current?.abort();
    window.addEventListener("pagehide", flush);
    window.addEventListener("pagehide", abort);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("pagehide", abort);
      abortRef.current?.abort();
    };
  }, []);

  const extractFirstUrl = (text) => {
    const match = String(text).match(/https?:\/\/[^\s<>"']+/i);
    if (!match) return null;
    return match[0].replace(/[),.;!?]+$/, "");
  };

  const showError = (error) => {
    setIsResponding(false);
    setScanPhase("idle");

    let errorText = "Something went wrong. Please try again.";

    if (error.message) {
      const msg = error.message.toLowerCase();
      if (msg.includes("agent mode") || msg.includes("zeu_agent_workspace")) {
        errorText = "Agent mode isn't configured on this server. Set ZEU_AGENT_WORKSPACE (or ZEU_AGENT_WORKSPACES for several) to workspace directories to enable it.";
      } else if (msg.includes("not configured") || msg.includes("multion_api_key")) {
        errorText = "The browser agent isn't configured. Add MULTION_API_KEY to the server environment.";
      } else if (msg.includes("credits")) {
        errorText = "The browser agent is out of MultiOn credits. Add credits to continue.";
      } else if (msg.includes("too fast") || msg.includes("rate limit") || msg.includes("rate-limited")) {
        errorText = "Slow down! You're sending messages too fast. Wait a moment and try again.";
      } else if (msg.includes("daily limit") || msg.includes("agent limit")) {
        errorText = "You've hit your daily limit. Come back tomorrow for more!";
      } else if (msg.includes("session expired") || msg.includes("session has expired")) {
        errorText = "Your session expired. Refreshing the page...";
        setTimeout(() => window.location.reload(), 1500);
      } else if (msg.includes("verification")) {
        errorText = "Security check failed. Please wait a moment and try again.";
      } else if (msg.includes("too long") || msg.includes("shorten")) {
        errorText = "Your message is too long! Try breaking it into shorter parts.";
      } else if (msg.includes("busy") || msg.includes("servers")) {
        errorText = "We're a bit busy right now! Try again in a moment.";
      } else if (msg.includes("browser agent")) {
        errorText = error.message.length < 300 ? error.message : "The browser agent could not complete the request.";
      } else if (msg.includes("unexpected") || msg.includes("something went wrong")) {
        errorText = "Oops! Something unexpected happened. Try refreshing the page.";
      } else if (error.message.length < 300) {
        errorText = error.message;
      }
    }

    const next = [...messagesRef.current, { type: "ai", text: errorText }];
    messagesRef.current = next;
    setMessages(next);
    persist(activeIdRef.current, next, modeRef.current);
  };

  const resetBrowseSession = async () => {
    const id = browseSessionId;
    setBrowseSessionId(null);
    if (!id) return;
    try {
      await fetch("/api/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", sessionId: id }),
      });
    } catch {
      // The session may already have expired; nothing else to do.
    }
  };

  const fetchBrowseResponse = async (instruction) => {
    try {
      let id = activeIdRef.current;
      if (!id) {
        id = uuidv4();
        activeIdRef.current = id;
        setActiveId(id);
      }
      const updatedMessages = [...messagesRef.current, { type: "user", text: instruction }];
      messagesRef.current = updatedMessages;
      setMessages(updatedMessages);
      setUserInput("");
      setIsResponding(true);
      setScanPhase("waiting");
      persist(id, updatedMessages, "browse");

      const body = {
        cmd: instruction,
        sessionId: browseSessionId || undefined,
        includeScreenshot: true,
      };

      // Start at the first URL mentioned in the instruction when a new session begins.
      if (!browseSessionId) {
        const startUrl = extractFirstUrl(instruction);
        if (startUrl) body.url = startUrl;
      }

      if (!isSessionVerified.current && turnstileToken) {
        body.turnstileToken = turnstileToken;
      }

      const response = await fetch("/api/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 403) {
          turnstileRef.current?.reset();
          setTurnstileToken("");
          isSessionVerified.current = false;
        }
        throw new Error(data.error || "The browser agent could not complete the request.");
      }

      if (data.sessionId) setBrowseSessionId(data.sessionId);
      isSessionVerified.current = true;
      if (typeof window !== "undefined") {
        sessionStorage.setItem(SESSION_VERIFIED_KEY, "1");
      }

      const next = [
        ...updatedMessages,
        {
          type: "ai",
          text: data.message || "The browser agent finished without a message.",
          browse: {
            status: data.status || "DONE",
            url: data.url || "",
            screenshot: data.screenshot || "",
          },
        },
      ];
      messagesRef.current = next;
      setMessages(next);
      persist(id, next, "browse");
      setScanPhase("idle");
      setIsResponding(false);
    } catch (error) {
      console.error("Error running browser instruction:", error);
      showError(error);
    }
  };

  const fetchAgentResponse = async (instruction) => {
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let id = activeIdRef.current;
      if (!id) {
        id = uuidv4();
        activeIdRef.current = id;
        setActiveId(id);
      }
      const updatedMessages = [...messagesRef.current, { type: "user", text: instruction }];
      messagesRef.current = updatedMessages;
      setMessages(updatedMessages);
      setUserInput("");
      setIsResponding(true);
      setScanPhase("waiting");
      persist(id, updatedMessages, "agent");

      // Recent history within a char budget; drop empty placeholders left by
      // interrupted runs (the route rejects empty assistant messages).
      const MAX_API_CHARS = 4000;
      const allMapped = updatedMessages
        .map((msg) => ({
          role: msg.type === "user" ? "user" : "assistant",
          content: msg.rawText || msg.text || "",
        }))
        .filter((msg) => msg.content.trim());
      const apiMessages = [];
      let charCount = 0;
      for (let i = allMapped.length - 1; i >= 0; i--) {
        const len = allMapped[i].content.length;
        if (charCount + len > MAX_API_CHARS) break;
        charCount += len;
        apiMessages.unshift(allMapped[i]);
      }
      if (!apiMessages.length) apiMessages.push(allMapped[allMapped.length - 1]);

      const body = { messages: apiMessages };
      if (!isSessionVerified.current && turnstileToken) {
        body.turnstileToken = turnstileToken;
      }

      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (response.status === 403) {
          turnstileRef.current?.reset();
          setTurnstileToken("");
          isSessionVerified.current = false;
        }
        throw new Error(data.error || "The agent could not complete the request.");
      }

      isSessionVerified.current = true;
      if (typeof window !== "undefined") {
        sessionStorage.setItem(SESSION_VERIFIED_KEY, "1");
      }

      setScanPhase("typing");
      let liveMessages = [
        ...updatedMessages,
        { type: "ai", text: "", agent: { steps: [], status: "running" } },
      ];
      messagesRef.current = liveMessages;
      setMessages(liveMessages);

      const updateAgent = (mutate) => {
        const last = liveMessages[liveMessages.length - 1];
        const agent = { ...last.agent, steps: [...last.agent.steps] };
        mutate(agent);
        liveMessages = [...liveMessages.slice(0, -1), { ...last, agent }];
        messagesRef.current = liveMessages;
        setMessages(liveMessages);
      };

      let finalText = "";
      let failed = null;

      const handleEvent = (event) => {
        if (event.type === "tool_call") {
          updateAgent((agent) => {
            agent.steps.push({ name: event.name, args: event.args || {} });
          });
        } else if (event.type === "tool_result") {
          updateAgent((agent) => {
            for (let i = agent.steps.length - 1; i >= 0; i--) {
              if (agent.steps[i].ok === undefined) {
                agent.steps[i] = { ...agent.steps[i], ok: event.ok, summary: event.summary || "" };
                break;
              }
            }
          });
        } else if (event.type === "delta") {
          finalText += event.text || "";
          const last = liveMessages[liveMessages.length - 1];
          liveMessages = [...liveMessages.slice(0, -1), { ...last, text: finalText }];
          messagesRef.current = liveMessages;
          setMessages(liveMessages);
        } else if (event.type === "done") {
          updateAgent((agent) => { agent.status = "done"; });
        } else if (event.type === "error") {
          failed = event.error || "The agent could not complete the request.";
          updateAgent((agent) => { agent.status = "error"; });
        }
      };

      // Buffered SSE reader: events arrive as `data: {json}\n\n` chunks.
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let sep;
        while ((sep = buffer.indexOf("\n\n")) >= 0) {
          const chunk = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            let event;
            try { event = JSON.parse(line.slice(5).trim()); } catch { continue; }
            handleEvent(event);
          }
        }
      }
      if (failed) throw new Error(failed);

      const last = liveMessages[liveMessages.length - 1];
      const finalStatus = last.agent.status === "running"
        ? (finalText ? "done" : "interrupted")
        : last.agent.status;
      const finalMessages = [
        ...liveMessages.slice(0, -1),
        { ...last, text: finalText, agent: { ...last.agent, status: finalStatus } },
      ];
      messagesRef.current = finalMessages;
      setMessages(finalMessages);
      persist(id, finalMessages, "agent");
      setScanPhase("idle");
      setIsResponding(false);
    } catch (error) {
      if (error?.name === "AbortError") {
        const msgs = messagesRef.current;
        const last = msgs[msgs.length - 1];
        if (last?.agent?.status === "running") {
          const next = [...msgs.slice(0, -1), { ...last, agent: { ...last.agent, status: "interrupted" } }];
          messagesRef.current = next;
          setMessages(next);
          persist(activeIdRef.current, next, "agent");
        }
        setIsResponding(false);
        setScanPhase("idle");
        return;
      }
      console.error("Error running agent task:", error);
      showError(error);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const fetchResponse = async () => {
    if (!userInput.trim()) return;
    if (mode === "browse") {
      await fetchBrowseResponse(userInput.trim());
      return;
    }
    if (mode === "agent") {
      await fetchAgentResponse(userInput.trim());
      return;
    }

    try {
      let id = activeIdRef.current;
      if (!id) {
        id = uuidv4();
        activeIdRef.current = id;
        setActiveId(id);
      }
      const updatedMessages = [...messagesRef.current, { type: "user", text: userInput }];
      messagesRef.current = updatedMessages;
      setMessages(updatedMessages);
      setUserInput("");
      setIsResponding(true);
      setScanPhase("waiting");
      persist(id, updatedMessages, "chat");

      // Trim conversation to fit within a token budget.
      // Send recent messages that fit under MAX_API_CHARS total.
      const MAX_API_CHARS = 4000;
      const allMapped = updatedMessages.map(msg => ({
        role: msg.type === "user" ? "user" : "assistant",
        content: msg.rawText || msg.text || ""
      }));
      let apiMessages = [];
      let charCount = 0;
      for (let i = allMapped.length - 1; i >= 0; i--) {
        const msgLen = allMapped[i].content.length;
        if (charCount + msgLen > MAX_API_CHARS) break;
        charCount += msgLen;
        apiMessages.unshift(allMapped[i]);
      }

      // Only send turnstile token on first request; session cookie handles the rest
      const body = { messages: apiMessages, web: webAccess };
      if (!isSessionVerified.current && turnstileToken) {
        body.turnstileToken = turnstileToken;
      }

      const response = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        if (response.status === 403) {
          turnstileRef.current?.reset();
          setTurnstileToken("");
        }
        throw new Error(await response.text());
      }

      // ── Real streaming: read tokens as they arrive ──
      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      // Add an empty AI message placeholder
      setScanPhase("typing");
      let liveMessages = [
        ...updatedMessages,
        { type: "ai", text: "", rawText: "", isTyping: true },
      ];
      messagesRef.current = liveMessages;
      setMessages(liveMessages);

      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const token = decoder.decode(value, { stream: true });
        fullText += token;

        liveMessages = [
          ...liveMessages.slice(0, -1),
          { type: "ai", text: fullText, rawText: fullText, isTyping: true },
        ];
        messagesRef.current = liveMessages;

        if (!streaming) continue; // accumulate but don't render yet

        // Render immediately at raw network speed
        setMessages(liveMessages);
      }

      const finalMessages = [
        ...liveMessages.slice(0, -1),
        { type: "ai", text: fullText, rawText: fullText, isTyping: false },
      ];
      messagesRef.current = finalMessages;
      setMessages(finalMessages);
      persist(id, finalMessages, "chat");
      setScanPhase("idle");
      setIsResponding(false);
      // Mark the tab as verified so the widget stays valid until the tab closes.
      isSessionVerified.current = true;
      if (typeof window !== "undefined") {
        sessionStorage.setItem(SESSION_VERIFIED_KEY, "1");
      }
    } catch (error) {
      console.error("Error fetching response:", error);
      showError(error);
    }
  };

  useEffect(() => {
    requestAnimationFrame(() => {
      if (chatEndRef.current) {
        chatEndRef.current.scrollIntoView({ behavior: "auto", block: "end" });
      }
    });
  }, [messages]);

  // ─── Conversation handlers ───
  const syncStore = useCallback((nextActiveId) => {
    let convs = conversationsRef.current;
    const id = activeIdRef.current;
    if (id && messagesRef.current.length) {
      convs = upsertConversation(convs, {
        id,
        messages: messagesRef.current,
        mode: modeRef.current,
      });
    }
    const saved = saveStore({ activeId: nextActiveId, conversations: convs });
    conversationsRef.current = saved;
    setConversations(saved);
  }, []);

  const closeSidebarOnMobile = () => {
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const newChat = () => {
    if (isResponding) return;
    resetBrowseSession();
    syncStore(null);
    activeIdRef.current = null;
    setActiveId(null);
    messagesRef.current = [];
    setMessages([]);
    modeRef.current = "chat";
    setMode("chat");
    setUserInput("");
    closeSidebarOnMobile();
  };

  const switchTo = (id) => {
    if (isResponding) return;
    closeSidebarOnMobile();
    if (id === activeIdRef.current) return;
    resetBrowseSession();
    syncStore(id);
    const target = conversationsRef.current.find((c) => c.id === id);
    activeIdRef.current = id;
    setActiveId(id);
    const msgs = target ? target.messages : [];
    messagesRef.current = msgs;
    setMessages(msgs);
    const restoredMode = target && (target.mode === "browse" || target.mode === "agent") ? target.mode : "chat";
    modeRef.current = restoredMode;
    setMode(restoredMode);
    setUserInput("");
  };

  const deleteConversation = (id) => {
    if (isResponding) return;
    const wasActive = id === activeIdRef.current;
    if (wasActive) resetBrowseSession();
    const convs = removeConversation(conversationsRef.current, id);
    let nextActive = activeIdRef.current;
    if (wasActive) {
      nextActive = convs.length ? convs[0].id : null;
      const target = convs.find((c) => c.id === nextActive);
      const msgs = target ? target.messages : [];
      messagesRef.current = msgs;
      setMessages(msgs);
      const restoredMode = target && (target.mode === "browse" || target.mode === "agent") ? target.mode : "chat";
      modeRef.current = restoredMode;
      setMode(restoredMode);
      activeIdRef.current = nextActive;
      setActiveId(nextActive);
      setUserInput("");
    }
    const saved = saveStore({ activeId: nextActive, conversations: convs });
    conversationsRef.current = saved;
    setConversations(saved);
  };

  const changeMode = (next) => {
    modeRef.current = next;
    setMode(next);
    if (activeIdRef.current && messagesRef.current.length) {
      persist(activeIdRef.current, messagesRef.current, next);
    }
  };

  const hasInteracted = messages.length > 0;
  const currentFontSize = FONT_SIZES[fontSize] || "15px";
  const activeTitle = conversations.find((c) => c.id === activeId)?.title || null;

  // Gate only in production so local runs work without Turnstile.
  const needsVerification = process.env.NODE_ENV === "production" && !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const isVerified = !needsVerification || !!turnstileToken || isSessionVerified.current;

  // Single stable Turnstile mount for the whole tab (never remounts on first send).
  const verificationSlot = needsVerification && !isSessionVerified.current ? (
    <div className="flex flex-col items-center gap-1.5">
      <Turnstile
        ref={turnstileRef}
        siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
        onSuccess={(token) => setTurnstileToken(token)}
        options={{ theme: "dark" }}
      />
      <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#6f6f6c]">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 0a8 8 0 100 16A8 8 0 008 0zm3.5 6.5l-4 4a.75.75 0 01-1.06 0l-2-2a.75.75 0 111.06-1.06L7 8.94l3.47-3.47a.75.75 0 111.06 1.06z" fill="#f38020" /></svg>
        Protected by Cloudflare
      </span>
    </div>
  ) : null;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#101010] text-[#e8e8e4]">
      <TitleBar
        title={activeTitle}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onOpenSettings={() => setShowSettings(true)}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar
          open={sidebarOpen}
          conversations={conversations}
          activeId={activeId}
          disabled={isResponding}
          onNewChat={newChat}
          onSelect={switchTo}
          onDelete={deleteConversation}
          onOpenSettings={() => setShowSettings(true)}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="relative flex flex-1 flex-col min-w-0">
          {hasInteracted && animationsEnabled && (
            <div className="pointer-events-none absolute inset-0 z-0 opacity-30">
              <GridScan
                isScanning={scanPhase !== "idle"}
                scanPhase={scanPhase}
                sensitivity={0.55}
                lineThickness={1}
                linesColor="#262626"
                gridScale={0.1}
                scanColor="#d97757"
                scanOpacity={0.5}
                enablePost={true}
                bloomIntensity={0.6}
                chromaticAberration={0.002}
                noiseIntensity={0.01}
                scanGlow={0.5}
                scanSoftness={2}
                scanDuration={1.5}
                scanDelay={0.5}
              />
            </div>
          )}

          <div className={cn("relative z-10 flex flex-1 flex-col min-h-0", !hasInteracted && "justify-center")}>
            {hydrated && (hasInteracted ? (
              <ThreadPane
                messages={messages}
                fontSize={currentFontSize}
                isResponding={isResponding}
                chatEndRef={chatEndRef}
              />
            ) : (
              <EmptyState />
            ))}
            <Composer
              value={userInput}
              onChange={setUserInput}
              onSend={fetchResponse}
              isResponding={isResponding}
              gateInput={!hasInteracted && !isVerified}
              mode={mode}
              onModeChange={changeMode}
              webAccess={webAccess}
              onToggleWeb={() => setWebAccess((v) => !v)}
              browseSessionId={browseSessionId}
              onResetBrowse={resetBrowseSession}
              verificationSlot={verificationSlot}
            />
          </div>
        </main>
      </div>

      <StatusBar
        mode={mode}
        webAccess={webAccess}
        isResponding={isResponding}
        scanPhase={scanPhase}
        verification={needsVerification ? (isVerified ? "verified" : "pending") : "local"}
      />

      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        streaming={streaming}
        onStreamingChange={() => setStreaming((v) => !v)}
        animationsEnabled={animationsEnabled}
        onAnimationsChange={() => setAnimationsEnabled((v) => !v)}
        fontSize={fontSize}
        onFontSizeChange={setFontSize}
      />
    </div>
  );
}
