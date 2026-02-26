import http from "node:http";
import type {
  HttpSyncServerInstance,
  HttpSyncServerOptions,
  SyncClientOptions,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
} from "./types";

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) =>
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
    );
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function writeJson(
  res: http.ServerResponse,
  code: number,
  payload: unknown,
): void {
  res.statusCode = code;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export function createHttpSyncServer<TState = unknown, TPushPayload = unknown>(
  options: HttpSyncServerOptions<TState, TPushPayload>,
): Promise<HttpSyncServerInstance<TState, TPushPayload>> {
  const host = options.host ?? "0.0.0.0";

  const getState = async () => {
    if (!options.onPullState) {
      return undefined as TState;
    }

    return await options.onPullState();
  };

  const pushFromPeer = async (payload: {
    fromNodeId?: string;
    data: TPushPayload;
  }) => {
    if (!options.onReceivePush) {
      return;
    }

    await options.onReceivePush(payload);
  };

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === "GET" && req.url === "/sync/pull") {
        const data = await getState();
        const response: SyncPullResponse<TState> = {
          nodeId: options.nodeId,
          data,
          ts: Date.now(),
        };
        writeJson(res, 200, response);
        return;
      }

      if (req.method === "POST" && req.url === "/sync/push") {
        const rawBody = await readBody(req);
        const body = JSON.parse(rawBody || "{}") as Partial<
          SyncPushRequest<TPushPayload>
        >;

        await pushFromPeer({
          fromNodeId: body.fromNodeId,
          data: body.data as TPushPayload,
        });

        const response: SyncPushResponse = {
          ok: true,
          ts: Date.now(),
        };
        writeJson(res, 200, response);
        return;
      }

      writeJson(res, 404, { error: "Not Found" });
    } catch (error) {
      writeJson(res, 500, {
        error: error instanceof Error ? error.message : "Internal Server Error",
      });
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, host, () => {
      server.off("error", reject);
      const address = server.address();
      const boundPort =
        typeof address === "object" && address ? address.port : options.port;

      resolve({
        port: boundPort,
        host,
        close: () =>
          new Promise((closeResolve) => server.close(() => closeResolve())),
        getState,
        pushFromPeer,
      });
    });
  });
}

function requestJson<T>(args: {
  hostname: string;
  port: number;
  method: "GET" | "POST";
  path: string;
  timeoutMs: number;
  body?: unknown;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const body =
      args.body === undefined ? undefined : JSON.stringify(args.body);

    const req = http.request(
      {
        hostname: args.hostname,
        port: args.port,
        method: args.method,
        path: args.path,
        timeout: args.timeoutMs,
        headers: {
          "content-type": "application/json",
          ...(body ? { "content-length": Buffer.byteLength(body) } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) =>
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
        );
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");

          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${raw}`));
            return;
          }

          try {
            resolve(JSON.parse(raw || "{}") as T);
          } catch {
            reject(new Error(`Invalid JSON response: ${raw}`));
          }
        });
      },
    );

    req.on("timeout", () => req.destroy(new Error("HTTP request timeout")));
    req.on("error", reject);

    if (body) {
      req.write(body);
    }

    req.end();
  });
}

export async function pushSync<TPushPayload = unknown>(args: {
  host: string;
  port: number;
  fromNodeId: string;
  data: TPushPayload;
  options?: SyncClientOptions;
}): Promise<SyncPushResponse> {
  const timeoutMs = args.options?.timeoutMs ?? 3000;
  return await requestJson<SyncPushResponse>({
    hostname: args.host,
    port: args.port,
    method: "POST",
    path: "/sync/push",
    timeoutMs,
    body: {
      fromNodeId: args.fromNodeId,
      data: args.data,
    },
  });
}

export async function pullSync<TState = unknown>(args: {
  host: string;
  port: number;
  options?: SyncClientOptions;
}): Promise<SyncPullResponse<TState>> {
  const timeoutMs = args.options?.timeoutMs ?? 3000;
  return await requestJson<SyncPullResponse<TState>>({
    hostname: args.host,
    port: args.port,
    method: "GET",
    path: "/sync/pull",
    timeoutMs,
  });
}
