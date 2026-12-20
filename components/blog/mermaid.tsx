"use client";

import { useEffect, useId, useRef } from "react";

export function Mermaid({ chart }: { chart: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const { default: mermaid } = await import("mermaid");
      const isDark = document.documentElement.classList.contains("dark");
      mermaid.initialize({
        startOnLoad: false,
        theme: isDark ? "dark" : "neutral",
        themeVariables: { fontFamily: "inherit" },
        er: { diagramPadding: 40 },
      });
      const { svg } = await mermaid.render(`mermaid-${id}`, chart);
      if (!cancelled && ref.current) {
        ref.current.innerHTML = svg;
        const svgEl = ref.current.querySelector("svg");
        if (svgEl) {
          const viewBox = svgEl.getAttribute("viewBox");
          const naturalWidth = viewBox ? Number(viewBox.split(/\s+/)[2]) : null;
          svgEl.removeAttribute("width");
          svgEl.removeAttribute("height");
          svgEl.style.width = naturalWidth ? `${naturalWidth}px` : "auto";
          svgEl.style.maxWidth = "100%";
          svgEl.style.height = "auto";
        }
      }
    };

    render();

    const observer = new MutationObserver(render);
    observer.observe(document.documentElement, { attributeFilter: ["class"] });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [chart, id]);

  return <div ref={ref} className="mt-10 mb-6 flex justify-center" />;
}
