import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

/** One request the host got: what a plain static host would log. */
export interface HostRequest {
  readonly method: string;
  /** Path and query as sent. */
  readonly url: string;
  readonly status: number;
}

export interface StaticHost {
  /** `http://127.0.0.1:<port>` */
  readonly origin: string;
  /** Every request in the order it came. */
  readonly requests: readonly HostRequest[];
  close(): Promise<void>;
}

export interface HostOptions {
  /** `redirect` (nginx, Apache, GitHub Pages, `python -m http.server`): `/agent` → `/agent/`. `serve`: `/agent` is answered with the folder's index.html as it is. */
  readonly folders?: "redirect" | "serve";
}

/**
 * A plain static host with no configuration, the way a copy of the playground is deployed: it serves `root` under
 * `prefix` (`""` = the server root, `/atomic-a2ui/playground`), a folder URL is answered with its `index.html`, and
 * everything else, outside the prefix and `api/` included, is a 404. It records every request it gets.
 */
export async function serveFolder(
  root: string,
  prefix: string,
  { folders = "redirect" }: HostOptions = {},
): Promise<StaticHost> {
  if (!existsSync(join(root, "index.html")))
    throw new Error(`static host: ${root} has no index.html (run the build first)`);
  const requests: HostRequest[] = [];
  const server: Server = createServer((request, response) => {
    const method = request.method ?? "GET";
    const url = request.url ?? "/";
    const answer = (status: number, headers: Record<string, string> = {}, file?: string) => {
      requests.push({ method, url, status });
      response.writeHead(status, headers);
      if (file === undefined || method === "HEAD") response.end(status === 404 ? "Not Found" : "");
      else createReadStream(file).pipe(response);
    };
    const { pathname, search } = new URL(url, "http://host");
    const inside = pathname === prefix || pathname.startsWith(`${prefix}/`);
    if (!inside || method === "POST") return answer(inside ? 405 : 404);
    const target = normalize(join(root, decodeURIComponent(pathname.slice(prefix.length))));
    if (!target.startsWith(root) || !existsSync(target)) return answer(404);
    if (statSync(target).isDirectory()) {
      const index = join(target, "index.html");
      if (!existsSync(index)) return answer(404);
      if (!pathname.endsWith("/") && folders === "redirect")
        return answer(301, { Location: `${pathname}/${search}` });
      return answer(200, { "Content-Type": TYPES[".html"] as string }, index);
    }
    return answer(
      200,
      { "Content-Type": TYPES[extname(target)] ?? "application/octet-stream" },
      target,
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
