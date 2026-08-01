import { Suspense } from "react";
import OperatingWorkbenchClient from "./OperatingWorkbenchClient";

export default function OperatingWorkbenchPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32 }}>正在进入 B2 经营工作台…</div>}>
      <OperatingWorkbenchClient />
    </Suspense>
  );
}
