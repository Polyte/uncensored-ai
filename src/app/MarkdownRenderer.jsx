"use client";
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy } from 'lucide-react';

const CodeBlock = ({ inline, className, children, ...props }) => {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const lang = match ? match[1] : '';
  const codeString = String(children).replace(/\n$/, '');

  const handleCopy = () => {
    navigator.clipboard.writeText(codeString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!inline && match) {
    return (
      <div className="relative rounded-lg overflow-hidden my-4 border border-[#262626]">
        <div className="flex justify-between items-center bg-[#171717] text-gray-400 px-4 py-2 text-xs font-mono">
          <span>{lang}</span>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 hover:text-white transition-colors bg-[#262626] hover:bg-[#333333] px-2.5 py-1 rounded"
            title="Copy code"
          >
            {copied ? <Check size={14} className="text-green-400"/> : <Copy size={14} />}
            {copied ? <span className="text-green-400">Copied!</span> : 'Copy'}
          </button>
        </div>
        <SyntaxHighlighter
          style={vscDarkPlus}
          language={lang}
          PreTag="div"
          customStyle={{ margin: 0, borderRadius: 0, background: '#101010', fontSize: '13px' }}
          {...props}
        >
          {codeString}
        </SyntaxHighlighter>
      </div>
    );
  }
  
  return (
    <code className={`${className} bg-[#1f1f1f] px-1.5 py-0.5 rounded-md text-[#ece8e2] font-mono text-sm border border-[#2e2e2c]`} {...props}>
      {children}
    </code>
  );
};

export const MarkdownRenderer = ({ content }) => {
  return (
    <div className="text-[#d6d6d2] leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code: CodeBlock,
          h1: ({node, ...props}) => <h1 className="font-serif-display text-2xl font-medium mt-6 mb-3 text-[#efecea]" {...props} />,
          h2: ({node, ...props}) => <h2 className="font-serif-display text-xl font-medium mt-5 mb-2.5 text-[#efecea]" {...props} />,
          h3: ({node, ...props}) => <h3 className="font-serif-display text-lg font-medium mt-4 mb-2 text-[#efecea]" {...props} />,
          h4: ({node, ...props}) => <h4 className="text-base font-semibold mt-3 mb-1.5 text-[#efecea]" {...props} />,
          p: ({node, ...props}) => <p className="my-2 leading-[1.75] text-[#c9c9c5]" {...props} />,
          ul: ({node, ...props}) => <ul className="list-disc pl-6 my-2 space-y-1.5" {...props} />,
          ol: ({node, ...props}) => <ol className="list-decimal pl-6 my-2 space-y-1.5" {...props} />,
          li: ({node, ...props}) => <li className="pl-1 text-[#c9c9c5] leading-relaxed" {...props} />,
          a: ({node, ...props}) => <a className="text-[#d97757] underline underline-offset-2 decoration-[#d97757]/40 hover:text-[#e08a6c] hover:decoration-[#e08a6c] transition-colors" target="_blank" rel="noopener noreferrer" {...props} />,
          blockquote: ({node, ...props}) => <blockquote className="border-l-2 border-[#d97757]/60 pl-4 py-1 my-3 bg-[#161616] rounded-r-lg text-[#a3a3a0] italic" {...props} />,
          table: ({node, ...props}) => <div className="overflow-x-auto my-4"><table className="w-full text-left border-collapse border border-[#2e2e2c]" {...props} /></div>,
          th: ({node, ...props}) => <th className="bg-[#1a1a1a] p-2.5 border border-[#2e2e2c] font-semibold text-[#e8e8e4]" {...props} />,
          td: ({node, ...props}) => <td className="p-2.5 border border-[#2e2e2c] text-[#c9c9c5]" {...props} />,
          strong: ({node, ...props}) => <strong className="text-[#efecea] font-semibold" {...props} />,
          hr: ({node, ...props}) => <hr className="border-[#2e2e2c] my-4" {...props} />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
