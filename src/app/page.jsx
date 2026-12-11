import Link from "next/link";
import {
  ArrowRight,
  Globe,
  Bot,
  MessageCircle,
  Feather,
  ShieldCheck,
  Sparkles,
  Plus,
} from "lucide-react";
import { FaGithub, FaLinkedin, FaTwitter } from "react-icons/fa";

const NAV_LINKS = [
  { href: "/chat", label: "Chat" },
  { href: "#modes", label: "Modes" },
  { href: "#faq", label: "FAQ" },
];

const MODES = [
  {
    id: "chat",
    Icon: MessageCircle,
    name: "Chat",
    tagline: "Straight answers, zero filters",
    description:
      "Ask anything. Streaming responses from GPT-OSS 120B with optional live web search, and no content filters.",
    points: ["Token-by-token streaming", "Optional live web search", "Markdown + code highlighting"],
  },
  {
    id: "browse",
    Icon: Globe,
    name: "Browse",
    tagline: "A cloud browser that does the clicking",
    description:
      "Point it at a site and give it an instruction. It navigates, clicks, reads, and reports back with a screenshot.",
    points: ["Full page navigation", "Screenshot of the result", "Session memory between steps"],
  },
  {
    id: "agent",
    Icon: Bot,
    name: "Agent",
    tagline: "Real tasks, real files",
    description:
      "A coding agent with workspaces and tool access. Tell it what to build and it plans, edits, and runs it.",
    points: ["Tool calls you can watch", "Multi-step planning", "Runs code in a workspace"],
  },
];

const FAQS = [
  {
    q: "What is this?",
    a: "A free, uncensored AI assistant. No login, no signup, no logs — open the chat and ask. It's powered by GPT-OSS 120B.",
  },
  {
    q: "Is it really free?",
    a: "Yes. Chat, web search, browsing, and agent mode are all free. If the server is busy, wait a moment and try again.",
  },
  {
    q: "Are my conversations stored?",
    a: "Conversation history stays in your own browser's local storage. Nothing you write is stored on the server, and there is no account to tie it to.",
  },
  {
    q: "How does web search work?",
    a: "Turn on the web toggle in chat and the model will decide when to search the live web, citing the sources it used in its reply.",
  },
  {
    q: "What can the Agent do?",
    a: "It can create files, edit code, run commands, and verify results inside configured workspaces, using actual tools you can watch step by step.",
  },
];

function SectionLabel({ children }) {
  return (
    <div className="font-mono text-[11px] tracking-[0.35em] text-[#d97757] uppercase">
      {children}
    </div>
  );
}

function FaqItem({ q, a }) {
  return (
    <details className="group border-b border-[#262626] py-5">
      <summary className="flex items-center justify-between gap-4 list-none">
        <span className="text-[15px] font-medium text-[#e8e8e4]">{q}</span>
        <span className="faq-chevron flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#333] text-[#a3a3a0] group-open:border-[#d97757] group-open:text-[#d97757]">
          <Plus size={13} />
        </span>
      </summary>
      <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-[#a3a3a0]">{a}</p>
    </details>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#101010] text-[#e8e8e4]">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-40 border-b border-[#262626] bg-[#101010]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-8 px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Uncensored AI home">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#d97757] text-[#101010]">
              <Feather size={14} strokeWidth={2.5} />
            </span>
            <span className="font-serif-display text-[17px] font-medium tracking-tight">
              Uncensored AI
            </span>
          </Link>
          <nav className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-[13px] text-[#a3a3a0] transition-colors hover:text-[#e8e8e4]"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <a
              href="https://github.com/AnkitNayak-dev"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="text-[#a3a3a0] transition-colors hover:text-[#e8e8e4]"
            >
              <FaGithub size={17} />
            </a>
            <Link
              href="/chat"
              className="rounded-full bg-[#d97757] px-4 py-1.5 text-[13px] font-medium text-[#101010] transition-colors hover:bg-[#e08a6c]"
            >
              Launch chat
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="mx-auto max-w-5xl px-4 pb-16 pt-20 text-center md:px-6 md:pt-28">
        <div className="mx-auto max-w-2xl">
          <SectionLabel>Uncensored AI</SectionLabel>
          <h1 className="font-serif-display mt-6 text-4xl font-normal leading-[1.15] tracking-tight text-[#efecea] md:text-6xl">
            Ask anything.
            <br />
            We don&apos;t judge.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-[#a3a3a0] md:text-base">
            Your thinking partner for big ambitions — and questionable curiosity.
            Free, anonymous, and completely unfiltered.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/chat"
              className="group flex items-center gap-2 rounded-full bg-[#d97757] px-6 py-2.5 text-[14px] font-medium text-[#101010] transition-colors hover:bg-[#e08a6c]"
            >
              Start chatting
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#modes"
              className="rounded-full border border-[#3a3a3a] px-6 py-2.5 text-[14px] font-medium text-[#e8e8e4] transition-colors hover:border-[#555] hover:bg-[#1a1a1a]"
            >
              See what it can do
            </a>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#6f6f6c]">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-[#d97757]" /> No login
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-[#d97757]" /> No signup
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-[#d97757]" /> No logs
            </span>
            <span className="flex items-center gap-1.5">
              <Sparkles size={12} className="text-[#d97757]" /> GPT-OSS 120B
            </span>
          </div>
        </div>
      </section>

      {/* ── Modes ── */}
      <section id="modes" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-14 md:px-6">
        <div className="text-center">
          <SectionLabel>Explore modes</SectionLabel>
          <h2 className="mt-4 font-serif-display text-3xl font-normal tracking-tight md:text-4xl">
            One assistant, three ways to work
          </h2>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {MODES.map(({ id, Icon, name, tagline, description, points }) => (
            <div
              key={id}
              className="flex flex-col rounded-2xl border border-[#262626] bg-[#151515] p-6 transition-colors hover:border-[#3a3a3a]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#333] bg-[#1c1c1c]">
                <Icon size={18} className="text-[#d97757]" />
              </div>
              <h3 className="mt-5 font-serif-display text-xl font-medium">{name}</h3>
              <p className="mt-1 text-[13px] font-medium text-[#e8e8e4]">{tagline}</p>
              <p className="mt-3 text-[13px] leading-relaxed text-[#a3a3a0]">{description}</p>
              <ul className="mt-4 space-y-1.5">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-[12.5px] text-[#a3a3a0]">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#d97757]" />
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                <Link
                  href="/chat"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#d97757] transition-colors hover:text-[#e08a6c]"
                >
                  Try {name} <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── FAQ ── */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-14 md:px-6">
        <div className="text-center">
          <SectionLabel>Frequently asked questions</SectionLabel>
          <h2 className="mt-4 font-serif-display text-3xl font-normal tracking-tight md:text-4xl">
            Good to know
          </h2>
        </div>
        <div className="mt-8 border-t border-[#262626]">
          {FAQS.map((f) => (
            <FaqItem key={f.q} {...f} />
          ))}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-[#262626]">
        <div className="mx-auto max-w-5xl px-4 py-12 md:px-6">
          <div className="grid gap-10 md:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#d97757] text-[#101010]">
                  <Feather size={12} strokeWidth={2.5} />
                </span>
                <span className="font-serif-display text-[15px] font-medium">Uncensored AI</span>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-[#6f6f6c]">
                Free, uncensored AI with no login, no signup, and no logs.
                Powered by GPT-OSS 120B.
              </p>
            </div>
            <FooterCol
              title="Product"
              links={[
                { label: "Chat", href: "/chat" },
                { label: "Web search", href: "/chat" },
                { label: "Browse agent", href: "/chat" },
                { label: "Coding agent", href: "/chat" },
              ]}
            />
            <FooterCol
              title="Resources"
              links={[
                { label: "FAQ", href: "#faq" },
                { label: "Modes", href: "#modes" },
                { label: "GitHub", href: "https://github.com/AnkitNayak-dev", external: true },
              ]}
            />
            <FooterCol
              title="Connect"
              links={[
                { label: "X (Twitter)", href: "https://x.com/AnkitNayak_dev", external: true },
                { label: "LinkedIn", href: "https://www.linkedin.com/in/ankitnayak-dev/", external: true },
                { label: "GitHub", href: "https://github.com/AnkitNayak-dev", external: true },
              ]}
            />
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#262626] pt-6 sm:flex-row">
            <p className="text-[11.5px] text-[#6f6f6c]">
              © 2026 Uncensored AI. Powered by GPT-OSS 120B.
            </p>
            <div className="flex items-center gap-4 text-[#6f6f6c]">
              <a
                href="https://github.com/AnkitNayak-dev"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="transition-colors hover:text-[#e8e8e4]"
              >
                <FaGithub size={15} />
              </a>
              <a
                href="https://x.com/AnkitNayak_dev"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter)"
                className="transition-colors hover:text-[#e8e8e4]"
              >
                <FaTwitter size={15} />
              </a>
              <a
                href="https://www.linkedin.com/in/ankitnayak-dev/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="transition-colors hover:text-[#e8e8e4]"
              >
                <FaLinkedin size={15} />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FooterCol({ title, links }) {
  return (
    <div>
      <h3 className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#6f6f6c]">
        {title}
      </h3>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <a
              href={l.href}
              {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="text-[13px] text-[#a3a3a0] transition-colors hover:text-[#e8e8e4]"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}