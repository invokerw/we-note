import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

export async function waitForApi(child, origin, timeoutMs = 30_000) {
  const url = `${origin}/healthz`;
  const deadline = performance.now() + timeoutMs;
  let lastFailure = "no response";
  // A failed spawn has no PID and emits its error on the next tick.
  if (child.pid === undefined && child.exitCode === null) await once(child, "spawn");

  for (;;) {
    if (child.exitCode !== null) throw new Error(`API exited with code ${child.exitCode}`);
    if (child.signalCode !== null) throw new Error(`API stopped with signal ${child.signalCode}`);
    const remainingMs = Math.ceil(deadline - performance.now());
    if (remainingMs <= 0) {
      throw new Error(`${url} did not become healthy within ${timeoutMs} ms (${lastFailure})`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(Math.min(1_000, remainingMs)) });
      await response.body?.cancel();
      if (response.ok) return;
      lastFailure = `HTTP ${response.status}`;
    } catch (error) {
      lastFailure = error.cause?.code ?? error.message;
    }
    await delay(Math.min(50, Math.max(0, deadline - performance.now())));
  }
}
