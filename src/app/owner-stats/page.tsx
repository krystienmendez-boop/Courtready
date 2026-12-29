import type { Metadata } from "next";
import { OwnerStatsView } from "@/components/OwnerStatsView";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Visitor analytics",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

type PageProps = {
  searchParams: Promise<{ key?: string | string[] }>;
};

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function OwnerStatsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  return <OwnerStatsView token={first(params.key)} />;
}
