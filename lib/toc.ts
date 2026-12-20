import { isValidElement, type ReactNode } from "react";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

export function headingText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(headingText).join("");
  if (isValidElement(node)) return headingText((node.props as { children?: ReactNode }).children);
  return "";
}

export interface TocHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

export function stripNumbering(text: string): string {
  return text.replace(/^\d+[.)]\s*/, "");
}

export function extractHeadings(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  for (const line of markdown.split("\n")) {
    const h2 = line.match(/^##\s+(.+)/);
    const h3 = line.match(/^###\s+(.+)/);
    if (h2) {
      const text = stripNumbering(h2[1].trim());
      headings.push({ level: 2, text, id: slugify(text) });
    } else if (h3) {
      const text = stripNumbering(h3[1].trim());
      headings.push({ level: 3, text, id: slugify(text) });
    }
  }
  return headings;
}
