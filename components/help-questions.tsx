"use client";

import { useEffect } from "react";
import { catalogStyles } from "@/components/catalog/catalog-frame";

export type HelpQuestion = { id: string; question: string; answer: string };

/** Questions that open in place. Opening one leaves its own link in the address bar, and that link arrives with it open. */
export function HelpQuestions({ items }: { items: HelpQuestion[] }) {
  useEffect(() => {
    const openLinked = () => {
      const linked = document.getElementById(window.location.hash.slice(1));
      if (!(linked instanceof HTMLDetailsElement)) return;
      linked.open = true;
      linked.scrollIntoView({ block: "start" });
    };
    openLinked();
    window.addEventListener("hashchange", openLinked);
    return () => window.removeEventListener("hashchange", openLinked);
  }, []);

  return (
    <div className="mt-8 grid gap-4">
      {items.map(({ id, question, answer }) => (
        <details key={id} id={id} className={`${catalogStyles.panel} scroll-mt-4 rounded-2xl`}
          onToggle={({ currentTarget }) => { if (currentTarget.open) window.history.replaceState(null, "", `#${id}`); }}>
          <summary className={`${catalogStyles.heading} ${catalogStyles.question} cursor-pointer rounded-2xl p-5 font-semibold`}>{question}</summary>
          <p className={`${catalogStyles.lead} px-5 pb-5 text-sm leading-6`}>{answer}</p>
        </details>
      ))}
    </div>
  );
}
