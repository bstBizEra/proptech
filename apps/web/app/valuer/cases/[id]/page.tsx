"use client";

import { t } from "@proptech/i18n";
import { useParams } from "next/navigation";

import { ReviewDesk } from "@/components/property/ReviewDesk";
import { ValuationView } from "@/components/property/ValuationView";

export default function ValuerCasePage() {
  const { id } = useParams<{ id: string }>();
  // Reviewers see the case as the customer does, plus the review desk (proposals, decisions, worksheets).
  return (
    <ValuationView path={`admin/valuations/${id}`}>
      {(v, lang) => <>
        {/* WP-0149: the asset's own post becomes a price for the market survey of its area. */}
        <a href={`/valuer/market?valuation=${id}`} data-testid="add-to-survey"
          className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-sm font-medium text-[var(--pt-brand)]">
          {t(lang, "addToSurvey")}</a>
        <ReviewDesk evaluation={v} lang={lang} />
      </>}
    </ValuationView>
  );
}
