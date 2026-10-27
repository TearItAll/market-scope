import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";
import { refreshShared } from "../lib/refresh";

// 私人網站：以 HTTP Basic 驗證保護所有頁面與 API（帳號不限，只比對密碼）。
// 密碼存在 Cloudflare secret，不進入程式碼；未設定時拒絕存取，避免部署後意外公開。
const AUTH_REALM = 'Basic realm="Market Scope", charset="UTF-8"';

async function digest(value: string) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

async function authorized(request: Request, password: string) {
  const header = request.headers.get("Authorization") ?? "";
  if (!header.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  const given = decoded.slice(decoded.indexOf(":") + 1);
  // 先雜湊成等長再用常數時間比較，不洩漏密碼長度或內容。
  const [a, b] = [new Uint8Array(await digest(given)), new Uint8Array(await digest(password))];
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// 通過密碼的回應不能被 CDN 當成公開內容快取，否則之後沒有密碼的請求可能直接拿到快取。
function privateCache(response: Response) {
  const cacheControl = response.headers.get("Cache-Control");
  if (!cacheControl || !/\bpublic\b/i.test(cacheControl)) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", cacheControl.replace(/\bpublic\b/gi, "private"));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function denied(status: 401 | 503) {
  return new Response(status === 401 ? "需要密碼才能瀏覽 Market Scope。" : "網站尚未設定存取密碼。", {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ...(status === 401 ? { "WWW-Authenticate": AUTH_REALM } : {}),
    },
  });
}

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    if (!import.meta.env.DEV) {
      if (!env.SITE_PASSWORD) return denied(503);
      if (!(await authorized(request, env.SITE_PASSWORD))) return denied(401);
      // run_worker_first 讓靜態檔也進到這裡；通過驗證後先找建置產出的檔案，找不到再交給 vinext。
      const { pathname } = new URL(request.url);
      if (env.ASSETS && (request.method === "GET" || request.method === "HEAD") && !pathname.startsWith("/api/") && /\.[a-z0-9]+$/i.test(pathname)) {
        const asset = await env.ASSETS.fetch(request);
        if (asset.status !== 404) return privateCache(asset);
      }
    }
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const response = await runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
    return import.meta.env.DEV ? response : privateCache(response);
  },
  // Cloudflare 排程（每 10 分鐘）：在背景更新共用快取，結果寫入 Workers 日誌。
  scheduled(controller: ScheduledController, _env: Cloudflare.Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      refreshShared(new Date(controller.scheduledTime)).then((results) => console.log(`refresh ${results.join(" | ")}`)),
    );
  },
};
