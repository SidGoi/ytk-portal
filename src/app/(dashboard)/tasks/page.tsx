import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLiveTaskActor } from "@/lib/taskHelpers";
import { MyTasksWorkspace } from "@/components/tasks/MyTasksWorkspace";
import { DashboardSkeleton } from "@/components/ui/PageSkeletons";

async function MyTasksGate() {
  await connection();
  const actor = await getLiveTaskActor();
  if (!actor) redirect("/login");
  if (!actor.canViewTasks) redirect("/");

  return (
    <MyTasksWorkspace
      viewerName={actor.name}
      canEditTasks={actor.canEditTasks}
      canAssignTasks={actor.canAssignTasks}
    />
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <MyTasksGate />
    </Suspense>
  );
}
