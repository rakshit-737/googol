import { FlightLogClient } from "@/components/results/FlightLogClient";

export const dynamic = "force-dynamic";

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  return <FlightLogClient runId={runId} />;
}
