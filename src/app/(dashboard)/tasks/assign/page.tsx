import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLiveTaskActor } from "@/lib/taskHelpers";
import { AssignTaskWorkspace } from "@/components/tasks/AssignTaskWorkspace";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";

async function AssignTaskGate() {
  await connection();
  const actor = await getLiveTaskActor();
  if (!actor) redirect("/login");
  if (!actor.canAssignTasks) redirect("/tasks");

  return <AssignTaskWorkspace />;
}

export default function AssignTaskPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AssignTaskGate />
    </Suspense>
  );
}
