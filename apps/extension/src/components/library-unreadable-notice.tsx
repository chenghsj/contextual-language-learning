import React, { useId, useState } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import type { UiLocale } from "../i18n/messages";
import { libraryNoticeCopy } from "../i18n/library-notice";
import { Button } from "./ui/button";

/** Damaged files stay visible to the user even though the rest of the library loads. */
export function LibraryUnreadableNotice({ ids, locale }: { ids: string[]; locale: UiLocale }) {
  const ui = libraryNoticeCopy(locale);
  const detailsId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const unique = [...new Set(ids)];
  return (
    <section
      role="status"
      data-ui="library-unreadable"
      className="flex min-w-0 items-start gap-2 rounded-md border border-primary/25 bg-primary/5 p-3 text-foreground"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <h3 className="text-ui-heading font-semibold">
          {ui.unreadableTitle.replace("{count}", String(unique.length))}
        </h3>
        <p className="mt-1 text-ui-body text-foreground/80">{ui.unreadableDescription}</p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 -ml-2 h-8 min-h-8 gap-1 px-2 text-xs text-foreground/80"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          onClick={() => setDetailsOpen(value => !value)}
        >
          {detailsOpen ? ui.hideDetails : ui.details}
          <ChevronDown
            aria-hidden="true"
            className={"size-3.5 " + (detailsOpen ? "rotate-180" : "")}
          />
        </Button>
        {detailsOpen && (
          <pre
            id={detailsId}
            className="mt-2 border-t border-primary/20 pt-2 font-sans text-xs leading-5 whitespace-pre-wrap wrap-anywhere text-foreground/80"
          >
            {unique.join("\n")}
          </pre>
        )}
      </div>
    </section>
  );
}
