"use client";

import { useParams } from "next/navigation";

import { SharePanel } from "@/components/property/SharePanel";
import { ValuationView } from "@/components/property/ValuationView";

export default function ValuationPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <ValuationView path={`valuations/${id}`}>
      {(v, lang) => v.outcome === "ISSUED" && <SharePanel evaluationId={v.id} lang={lang} />}
    </ValuationView>
  );
}
