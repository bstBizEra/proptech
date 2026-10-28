"use client";

import { useParams } from "next/navigation";

import { ValuationView } from "@/components/ValuationView";

export default function AdminValuationPage() {
  const { id } = useParams<{ id: string }>();
  return <ValuationView path={`admin/valuations/${id}`} />;
}
