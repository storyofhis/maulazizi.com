"use client";

import { useEffect, useState } from "react";
import { extractHeadings } from "@/lib/toc";
import { GlassCard } from "@/components/liquid-glass/glass-card";

export function TableOfContents({ content }: { content: string }) {
  const headings = extractHeadings(content);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveId(entry.target.id);
        });
      },
      { rootMargin: "-112px 0px -70% 0px" }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);

  if (headings.length < 2) return null;

  return (
    <nav aria-label="Table of contents" className="hidden lg:block w-[220px] shrink-0">
      <GlassCard live className="sticky top-28 rounded-2xl p-5">
        <div className="flex flex-col">
          {headings.map((h) => {
            const isActive = activeId === h.id;
            return (
              <a
                key={h.id}
                href={`#${h.id}`}
                aria-current={isActive ? "location" : undefined}
                className={`py-1 text-body-sm leading-snug transition-colors duration-150 ${
                  h.level === 3 ? "ml-4" : ""
                } ${
                  isActive
                    ? "text-ink-primary dark:text-ink-inverse font-medium"
                    : "text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse"
                }`}
              >
                {h.text}
              </a>
            );
          })}
        </div>
      </GlassCard>
    </nav>
  );
}
