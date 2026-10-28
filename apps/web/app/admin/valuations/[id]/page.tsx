"use client";

import { useParams } from "next/navigation";

import { ReviewDesk } from "@/components/ReviewDesk";
import { ValuationView } from "@/components/ValuationView";

export default function AdminValuationPage() {
  const { id } = useParams<{ id: string }>();
  // Reviewers see the case as the customer does, plus the review desk (proposals, decisions, worksheets).
  return (
    <ValuationView path={`admin/valuations/${id}`}>
      {(v, lang) => <ReviewDesk evaluation={v} lang={lang} />}
    </ValuationView>
  );
}
