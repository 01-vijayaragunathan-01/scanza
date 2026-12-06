/**
 * Cleanup hooks run on SIGTERM/SIGINT (see server.ts). Modules register their own
 * resources (Prisma, Redis, Socket.io) so server.ts doesn't import them eagerly.
 */
type Hook = { name: string; fn: () => Promise<unknown> | unknown };
const hooks: Hook[] = [];

export function onShutdown(name: string, fn: Hook['fn']): void {
  hooks.push({ name, fn });
}

export async function runShutdownHooks(log: (msg: string, err?: unknown) => void): Promise<void> {
  for (const { name, fn } of [...hooks].reverse()) {
    try {
      await fn();
      log(`closed ${name}`);
    } catch (err) {
      log(`failed to close ${name}`, err);
    }
  }
}
