import { PlayArena } from "@/components/game/PlayArena";

export const dynamic = "force-dynamic";

export default async function PlayPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  return <PlayArena runId={runId} />;
}
