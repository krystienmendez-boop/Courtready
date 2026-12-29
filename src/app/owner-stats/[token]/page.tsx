import type { Metadata } from "next";
import { OwnerStatsView } from "@/components/OwnerStatsView";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Visitor analytics",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

type PageProps = {
  params: Promise<{ token: string }>;
};

export default async function OwnerStatsTokenPage({ params }: PageProps) {
  const { token } = await params;
  return <OwnerStatsView token={token} />;
}
