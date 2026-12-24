"use client";

import React from "react";

/**
 * Lightweight, XSS-safe Markdown renderer for chat messages.
 * Supports: headings, bullet/numbered lists, paragraphs, **bold**, *italic*, and `inline code`.
 * Never uses dangerouslySetInnerHTML.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches: **bold**, `code`, or *italic* (non-greedy)
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\*[^*]\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-stone-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-stone-200/70 px-1 py-0.5 font-mono text-[12px] text-stone-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function MarkdownText({
  text,
  inverted = false,
}: {
  text: string;
  inverted?: boolean;
}) {
  if (inverted) {
    return <div className="whitespace-pre-wrap">{text}</div>;
  }

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Bullet list (- or *)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${blockKey++}`}
          className="my-1.5 list-disc space-y-1 pl-5 marker:text-orange-500"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `li-${blockKey}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+[.)]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${blockKey++}`}
          className="my-1.5 list-decimal space-y-1 pl-5 marker:font-medium marker:text-orange-600"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `oli-${blockKey}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p
          key={`h-${blockKey++}`}
          className="mt-2 mb-1 font-semibold text-stone-900"
        >
          {renderInline(headingMatch[2]!, `h-${blockKey}`)}
        </p>
      );
      i += 1;
      continue;
    }

    // Paragraph (combine consecutive non-empty plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !/^[-*•]\s+/.test((lines[i] ?? "").trim()) &&
      !/^\d+[.)]\s+/.test((lines[i] ?? "").trim()) &&
      !/^#{1,3}\s+/.test((lines[i] ?? "").trim())
    ) {
      paraLines.push(lines[i] ?? "");
      i += 1;
    }
    blocks.push(
      <p key={`p-${blockKey++}`} className="my-1 leading-relaxed">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, `p-${blockKey}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-0.5 text-sm text-stone-800">{blocks}</div>;
}
