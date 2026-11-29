const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;

// How long a shutdown may wait for running requests. SHUTDOWN_TIMEOUT_MS sets it, in milliseconds.
// Anything that is not a positive whole number means the default.
export function shutdownTimeoutMs(env: NodeJS.ProcessEnv): number {
  const value = Number(env.SHUTDOWN_TIMEOUT_MS);
  return Number.isInteger(value) && value > 0 ? value : DEFAULT_SHUTDOWN_TIMEOUT_MS;
}

type ShutdownServer = {
  close(callback: (error?: Error) => void): unknown;
  closeAllConnections(): void;
};

export type ShutdownOptions = {
  server: ShutdownServer;
  releaseResources: () => Promise<void>; // the database connections
  timeoutMs: number;
  exit: (code: number) => void;
  log: (message: string) => void;
  logError: (message: string, error?: unknown) => void;
};

// Stops the server in order: no new requests, let the running ones finish, then release the
// database connections. A request that never ends must not keep the process alive for ever, so
// after timeoutMs the remaining connections are closed and the process exits with 1. A second
// signal while shutting down exits at once.
export function createShutdown({ server, releaseResources, timeoutMs, exit, log, logError }: ShutdownOptions) {
  let shuttingDown = false;

  return async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
      log(`${signal} received again, exiting now`);
      exit(1);
      return;
    }
    shuttingDown = true;
    log(`${signal} received, shutting down`);

    const timer = setTimeout(() => {
      logError(`Shutdown did not finish in ${timeoutMs} ms, closing the remaining connections`);
      server.closeAllConnections();
      exit(1);
    }, timeoutMs);
    timer.unref();

    try {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await releaseResources();
      clearTimeout(timer);
      exit(0);
    } catch (error) {
      clearTimeout(timer);
      logError('Shutdown failed', error);
      exit(1);
    }
  };
}
