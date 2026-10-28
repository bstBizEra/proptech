"use client";

import { useParams } from "next/navigation";

import { ValuationView } from "@/components/ValuationView";

export default function ValuationPage() {
  const { id } = useParams<{ id: string }>();
  return <ValuationView path={`valuations/${id}`} />;
}
