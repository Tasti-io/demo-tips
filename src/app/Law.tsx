/**
 * The two sections of British Columbia's Employment Standards Act this demo builds in,
 * linked to the Branch's own interpretation pages.
 */
import type { ReactNode } from "react";

export const LAW_URL = {
  "s.30.3":
    "https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/forms-resources/igm/esa-part-3-section-30-3",
  "s.30.4":
    "https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/forms-resources/igm/esa-part-3-section-30-4",
} as const;

export type Section = keyof typeof LAW_URL;

/** A small chip naming the section, linking to the official interpretation. */
export function LawChip({ section }: { section: Section }) {
  return (
    <a
      href={LAW_URL[section]}
      target="_blank"
      rel="noopener noreferrer"
      className="num inline-flex items-center rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent-text hover:underline"
      title={`Employment Standards Act ${section}, the Branch's interpretation`}
    >
      ESA {section}
    </a>
  );
}

export function LawLink({ section, children }: { section: Section; children?: ReactNode }) {
  return (
    <a
      href={LAW_URL[section]}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent-text hover:underline"
    >
      {children ?? section}
    </a>
  );
}

/** The footnote every tab ends on. */
export function LawNote() {
  return (
    <p className="mt-6 max-w-[78ch] text-[12.5px] leading-[1.6] text-muted">
      <b className="font-semibold text-fg">Not legal advice.</b> The two rules built in here come from British
      Columbia&rsquo;s Employment Standards Act, <LawLink section="s.30.3" /> and <LawLink section="s.30.4" />, and the
      Employment Standards Branch&rsquo;s interpretation of them. Harbour &amp; Co, its people and its tips are
      fictional.
    </p>
  );
}
