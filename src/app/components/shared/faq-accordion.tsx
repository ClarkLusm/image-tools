"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

type FAQItem = { q: string; a: string };

interface FAQAccordionProps {
  items: FAQItem[];
  defaultOpenIndex?: number;
}

export function FAQAccordion({ items, defaultOpenIndex = 0 }: FAQAccordionProps) {
  const id = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(items.length > 0 ? defaultOpenIndex : null);

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const buttonId = `${id}-question-${index}`;
        const panelId = `${id}-answer-${index}`;
        return <div key={item.q} className="min-w-0 rounded-ui-lg border border-border bg-surface">
          <h3>
            <button id={buttonId} type="button" aria-expanded={isOpen} aria-controls={panelId}
              onClick={() => setOpenIndex((current) => current === index ? null : index)}
              className="ui-control flex w-full items-center justify-between gap-3 rounded-ui-md px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted sm:px-5">
              <span className="min-w-0 break-words">{item.q}</span>
              <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} />
            </button>
          </h3>
          <div id={panelId} hidden={!isOpen} aria-labelledby={buttonId} className="border-t border-border px-4 py-4 sm:px-5">
            <p className="break-words text-sm leading-relaxed text-body">{item.a}</p>
          </div>
        </div>;
      })}
    </div>
  );
}
