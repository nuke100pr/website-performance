import { lookup } from "node:dns/promises";
import http from "node:http";
import net from "node:net";
import ip from "ipaddr.js";
export function normalize(raw: string) {
  const u = new URL(raw);
  if (
    !["https:", "http:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    raw.length > 2048
  )
    throw Error("Invalid destination");
  u.hash = "";
  return u.href;
}
export function allowed(address: string) {
  const a = ip.parse(address);
  return (
    a.range() === "unicast" &&
    (a.kind() === "ipv4"
      ? address !== "168.63.129.16"
      : a.match(ip.parse("2000::"), 3))
  );
}
export async function resolvePublic(host: string) {
  const answers = await lookup(host.replace(/^\[|\]$/g, ""), {
    all: true,
    verbatim: false,
  });
  if (!answers.length || !answers.every((x) => allowed(x.address)))
    throw Error("Restricted address");
  return answers[0].address;
}
// Pin every connection, including redirects and subresources, to the checked IP.
export async function proxy() {
  const sockets = new Set<net.Socket>();
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(normalize(req.url!));
      if (url.protocol !== "http:" || !["GET", "HEAD"].includes(req.method!))
        throw Error();
      const out = http.request(
        {
          host: await resolvePublic(url.hostname),
          port: 80,
          path: url.pathname + url.search,
          method: req.method,
          agent: false,
          headers: {
            host: url.host,
            accept: req.headers.accept || "*/*",
            "user-agent": req.headers["user-agent"] || "Chrome",
          },
        },
        (r) => {
          res.writeHead(r.statusCode!, r.headers);
          r.pipe(res);
        },
      );
      out.on("error", () => res.destroy());
      res.on("close", () => out.destroy());
      out.end();
    } catch {
      res.writeHead(403).end();
    }
  });
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  server.on("connect", async (req, s, head) => {
    try {
      if (!/^(\[[a-f\d:]+\]|[\w.-]+):443$/i.test(req.url!)) throw Error();
      const host = await resolvePublic(req.url!.slice(0, -4));
      if (s.destroyed) return;
      function attach(tunnel: net.Socket) {
        if (s.destroyed) {
          tunnel.destroy();
          return;
        }
        s.write("HTTP/1.1 200 OK\r\n\r\n");
        tunnel.write(head);
        s.pipe(tunnel).pipe(s);
        tunnel.on("error", () => s.destroy());
        s.on("error", () => tunnel.destroy());
        s.on("close", () => tunnel.destroy());
        tunnel.on("close", () => s.destroy());
      }
      // Use only with a trusted upstream enforcing public egress independently.
      if (process.env.SCAN_PROXY) {
        const upstream = new URL(process.env.SCAN_PROXY);
        const request = http.request({
          hostname: upstream.hostname,
          port: upstream.port || 80,
          method: "CONNECT",
          path: req.url,
          headers: { host: req.url! },
          agent: false,
        });
        request.on("connect", (r, sock) => {
          if (r.statusCode === 200) attach(sock);
          else {
            sock.destroy();
            s.destroy();
          }
        });
        request.on("error", () => s.destroy());
        request.end();
      } else {
        const t = net.connect(443, host, () => attach(t));
        t.on("error", () => s.destroy());
      }
    } catch {
      s.destroy();
    }
  });
  await new Promise<void>((ok, fail) =>
    server.on("error", fail).listen(0, "127.0.0.1", ok),
  );
  return {
    port: (server.address() as net.AddressInfo).port,
    close() {
      server.close();
      for (const s of sockets) s.destroy();
    },
  };
}
