import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/atom-one-dark.css";
import { CodeBlock } from "@/components/blog/code-block";
import { Mermaid } from "@/components/blog/mermaid";
import { ValuePropositionCanvasDiagram } from "@/components/blog/value-proposition-canvas-diagram";
import { Clock, Calendar } from "lucide-react";
import { ViewCounter } from "@/components/blog/view-counter";
import { LikeButton } from "@/components/blog/like-button";
import { CommentSection } from "@/components/blog/comment-section";
import { BackLink } from "@/components/molecules/back-link";
import { TechTag } from "@/components/atoms/tech-tag";
import { TableOfContents } from "@/components/blog/table-of-contents";
import { slugify, headingText, stripNumbering } from "@/lib/toc";
import Link from "next/link";
import type { BlogPost } from "@/lib/blog-data";

interface BlogPostViewProps {
  post: BlogPost;
  slug: string;
  backHref: string;
  backLabel: string;
  moreHref: string;
  moreLabel: string;
}

export function BlogPostView({ post, slug, backHref, backLabel, moreHref, moreLabel }: BlogPostViewProps) {
  return (
    <article className="min-h-screen bg-bg-primary dark:bg-bg-dark pt-10 md:pt-28 pb-20 md:pb-40 px-6">
      <div className="max-w-[960px] mx-auto">
        <div className="max-w-[720px]">
          <BackLink href={backHref} label={backLabel} />

          <header className="mb-10 md:mb-20">
            <div className="flex flex-wrap items-center gap-3 md:gap-5 font-mono text-mono-sm text-ink-tertiary mb-6">
              <span className="flex items-center gap-1.5">
                <Calendar size={13} />
                {post.date}
              </span>
              <span className="opacity-30">·</span>
              <span className="flex items-center gap-1.5">
                <Clock size={13} />
                {post.readTime}
              </span>
              <span className="opacity-30">·</span>
              <ViewCounter slug={slug} />
            </div>

            <h1 className="font-display text-display-xl leading-[1.1] tracking-tight text-ink-primary dark:text-ink-inverse mb-8 text-balance">
              {post.title}
            </h1>

            <div className="flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <TechTag key={tag}>{tag}</TechTag>
              ))}
            </div>
          </header>
        </div>

        <div className="flex gap-12">
          <div
            className="
              flex-1 min-w-0 max-w-[720px]
              prose prose-neutral dark:prose-invert max-w-none
              prose-headings:font-display prose-headings:tracking-tight
              prose-h2:text-display-lg prose-h2:mt-12 prose-h2:mb-4 prose-h2:scroll-mt-28
              prose-h2:text-ink-primary dark:prose-h2:text-ink-inverse
              prose-h3:text-display-md prose-h3:font-semibold prose-h3:mt-8 prose-h3:mb-3 prose-h3:scroll-mt-28
              prose-h3:text-ink-primary dark:prose-h3:text-ink-inverse
              prose-p:text-body-md prose-p:leading-relaxed
              prose-p:text-ink-secondary dark:prose-p:text-ink-tertiary
              prose-li:text-body-md prose-li:text-ink-secondary dark:prose-li:text-ink-tertiary
              prose-strong:text-ink-primary dark:prose-strong:text-ink-inverse prose-strong:font-semibold
              prose-blockquote:border-l-2 prose-blockquote:border-accent dark:prose-blockquote:border-accent-dark
              prose-blockquote:not-italic prose-blockquote:pl-5
              prose-blockquote:text-ink-secondary dark:prose-blockquote:text-ink-tertiary
              prose-a:text-ink-primary dark:prose-a:text-ink-inverse
              prose-a:underline prose-a:underline-offset-4 prose-a:decoration-border-strong
              hover:prose-a:decoration-ink-primary dark:hover:prose-a:decoration-ink-inverse
              prose-pre:p-0 prose-pre:bg-transparent prose-pre:border-none
              prose-img:rounded-lg prose-img:w-full
              prose-table:text-body-sm
              prose-th:font-mono prose-th:text-mono-sm prose-th:uppercase prose-th:tracking-wide
              prose-th:text-ink-tertiary prose-th:font-normal
              prose-td:text-ink-secondary dark:prose-td:text-ink-tertiary
              prose-hr:border-border-subtle dark:prose-hr:border-border-strong
            "
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeRaw, rehypeHighlight]}
              components={{
                pre({ children }) {
                  const code = children as React.ReactElement<{ className?: string; children?: React.ReactNode }>;
                  if (code?.props?.className?.includes("language-mermaid")) {
                    return <Mermaid chart={String(code.props.children).replace(/\n$/, "")} />;
                  }
                  return <CodeBlock>{children}</CodeBlock>;
                },
                // @ts-expect-error -- custom tag emitted by rehype-raw, not a standard HTML element
                "value-proposition-canvas": () => <ValuePropositionCanvasDiagram />,
                a: ({ href, children }) => (
                  <a
                    href={href}
                    className="text-ink-primary dark:text-ink-inverse underline underline-offset-4 decoration-border-strong hover:decoration-ink-primary dark:hover:decoration-ink-inverse transition-colors"
                  >
                    {children}
                  </a>
                ),
                h2: ({ children }) => {
                  const text = stripNumbering(headingText(children));
                  return <h2 id={slugify(text)}>{text}</h2>;
                },
                h3: ({ children }) => {
                  const text = stripNumbering(headingText(children));
                  return <h3 id={slugify(text)}>{text}</h3>;
                },
              }}
            >
              {post.content}
            </ReactMarkdown>
          </div>

          <TableOfContents content={post.content} />
        </div>

        <div className="max-w-[720px]">
          <LikeButton slug={slug} />
          <CommentSection slug={slug} />

          <footer className="mt-16 md:mt-24 pt-10 border-t border-border-subtle dark:border-border-strong">
            <div className="flex items-center justify-between">
              <p className="text-body-sm text-ink-tertiary">Thanks for reading.</p>
              <Link
                href={moreHref}
                className="font-mono text-mono-sm text-ink-secondary dark:text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse transition-colors duration-150"
              >
                {moreLabel}
              </Link>
            </div>
          </footer>
        </div>
      </div>
    </article>
  );
}
