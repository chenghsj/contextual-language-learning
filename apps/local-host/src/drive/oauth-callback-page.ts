/**
 * Self-contained OAuth callback UI. The Native Host serves this directly over
 * localhost, so it cannot depend on Chrome extension assets or network fonts.
 * shadcn-style Card / Badge / Alert primitives reuse the app's warm
 * color tokens without loading React inside the Native Messaging process.
 */
export type OAuthCallbackOutcome = "success" | "error";
/** Embedded at build time: the localhost OAuth page cannot load Chrome extension assets. */
const BRAND_ICON =
  "data:image/png;base64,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";

const styles = `
  :root {
    color-scheme: light;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", sans-serif;
    --background: oklch(0.9818 0.0054 95.0986);
    --foreground: oklch(0.3438 0.0269 95.7226);
    --card: oklch(0.995 0.003 95);
    --muted: oklch(0.9341 0.0153 90.2390);
    --muted-foreground: oklch(0.5341 0.0078 97.4503);
    --border: oklch(0.8847 0.0069 97.3627);
    --primary: oklch(0.6171 0.1375 39.0427);
    --primary-foreground: white;
    --ring: oklch(0.6171 0.1375 39.0427);
    --radius: 16px;
  }
  * { box-sizing: border-box; }
  body {
    min-width: 320px; min-height: 100vh; margin: 0;
    padding: clamp(24px, 7vw, 64px) 18px;
    display: grid; place-items: center;
    background: var(--background); color: var(--foreground);
    line-height: 1.55; -webkit-font-smoothing: antialiased;
  }
  main { width: min(100%, 420px); }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
  .brand-mark { display: block; width: 34px; height: 34px; object-fit: contain; border-radius: 10px; }
  .brand-name { font-size: 14px; font-weight: 700; letter-spacing: -.015em; }
  .brand-sub { display: block; font-size: 12px; color: var(--muted-foreground); font-weight: 400; }
  [data-slot="card"] {
    overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius);
    background: var(--card); box-shadow: 0 8px 30px #32271a0c, 0 2px 5px #32271a06;
  }
  .card-body { padding: clamp(18px, 5vw, 24px); }
  .topline { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  [data-slot="badge"] {
    display: inline-flex; align-items: center; gap: 6px; width: fit-content;
    border: 1px solid var(--border); border-radius: 999px;
    background: var(--muted); padding: 3px 10px;
    font-size: 11px; font-weight: 650;
  }
  .badge-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--primary); }
  .symbol {
    display: grid; place-items: center; width: 40px; height: 40px;
    border-radius: 12px; margin-top: 16px;
    background: color-mix(in oklch, var(--primary) 12%, var(--card));
    color: var(--primary);
  }
  .symbol svg { display: none; width: 21px; height: 21px; }
  [data-state="pending"] .symbol .pending-icon,
  [data-state="success"] .symbol .success-icon,
  [data-state="error"] .symbol .error-icon { display: block; }
  [data-state="pending"] .symbol .pending-icon { animation: rotate 1.15s linear infinite; }
  [data-state="success"] .symbol { display: none; }
  [data-state="error"] .symbol {
    background: #fff0ed; color: #b94131;
  }
  h1 { margin: 12px 0 6px; font-size: clamp(20px, 5vw, 23px); line-height: 1.3; letter-spacing: -.035em; }
  .description { margin: 0; color: var(--muted-foreground); font-size: 13px; }
  [data-slot="alert"] {
    display: flex; align-items: flex-start; gap: 11px; margin-top: 15px;
    padding: 14px; border: 1px solid var(--border); border-radius: 12px;
    background: var(--muted);
  }
  .alert-icon { flex-shrink: 0; width: 17px; height: 17px; margin-top: 2px; color: var(--primary); }
  .alert-heading { font-size: 12px; font-weight: 700; }
  .alert-copy { margin: 3px 0 0; color: var(--muted-foreground); font-size: 12px; }
  [data-state="pending"] [data-slot="alert"],
  [data-state="success"] [data-slot="alert"] { display: none; }
  [data-state="error"] [data-slot="alert"] { background: #fff8f6; border-color: #efc8bf; }
  [data-state="error"] .alert-icon { color: #b94131; }
  .separator { height: 1px; margin: 18px 0 13px; background: var(--border); }
  [data-state="success"] .separator { display: none; }
  [data-state="success"] .footer { margin-top: 17px; }
  .footer { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
  .footnote { margin: 0; font-size: 11px; color: var(--muted-foreground); }
  [data-state="success"] .badge-dot { background: #197a42; }
  [data-state="error"] .badge-dot { background: #b94131; }
  @keyframes rotate { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    [data-state="pending"] .symbol .pending-icon { animation: none; }
  }
  @media (prefers-color-scheme: dark) {
    :root {
      color-scheme: dark;
      --background: oklch(0.2679 0.0036 106.6427);
      --foreground: oklch(0.9576 0.0027 106.4494);
      --card: oklch(0.2928 0.0018 106.5092);
      --muted: oklch(0.2213 0.0038 106.7070);
      --muted-foreground: oklch(0.7713 0.0169 99.0657);
      --border: oklch(0.3618 0.0101 106.8928);
      --primary: oklch(0.6724 0.1308 38.7559);
      --primary-foreground: oklch(0.1908 0.0020 106.5859);
      --ring: var(--primary);
    }
    [data-state="success"] .symbol { background: #183c2a; color: #83d6a4; }
    [data-state="error"] .symbol { background: #4b2926; color: #f1a49d; }
    [data-state="error"] [data-slot="alert"] { background: #382723; border-color: #654139; }
  }
`;

function checkedNonce(nonce: string): string {
  if (!/^[a-zA-Z0-9_-]{20,128}$/.test(nonce)) throw new Error("Invalid callback CSP nonce");
  return nonce;
}

/** Send as the first HTTP chunk so the user sees progress during token storage. */
export function oauthCallbackPageStart(nonce: string): string {
  const safeNonce = checkedNonce(nonce);
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>正在連結 Google Drive · Contextual Language Learning</title>
<style nonce="${safeNonce}">${styles}</style></head>
<body data-state="pending">
<main>
  <header class="brand">
    <img class="brand-mark" src="${BRAND_ICON}" alt="" aria-hidden="true">
    <span class="brand-name">Contextual Language Learning<span class="brand-sub">Google Drive 帳號連結</span></span>
  </header>
  <section data-slot="card" aria-labelledby="oauth-title">
    <div class="card-body">
      <div class="topline">
        <span data-slot="badge"><span class="badge-dot" aria-hidden="true"></span><span id="oauth-badge">正在處理</span></span>
        <span class="brand-sub">Google Drive</span>
      </div>
      <div class="symbol" aria-hidden="true">
        <svg class="pending-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9"/></svg>
        <svg class="success-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg>
        <svg class="error-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/></svg>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h1 id="oauth-title">正在完成 Google Drive 連結</h1>
        <p class="description" id="oauth-description">已收到 Google 授權回應，正在驗證帳號並將授權安全儲存在本機。</p>
      </div>
      <aside data-slot="alert" aria-labelledby="oauth-alert-title">
        <svg class="alert-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/></svg>
        <div><div class="alert-heading" id="oauth-alert-title">下一步</div>
          <p class="alert-copy" id="oauth-next-step">請稍候。完成後可以回到 Contextual Language Learning 側邊欄。</p>
        </div>
      </aside>
      <div class="separator"></div>
      <footer class="footer">
        <p class="footnote" id="oauth-footnote">此頁面不會顯示或儲存你的 Google 憑證。</p>
      </footer>
    </div>
  </section>
</main>
<script nonce="${safeNonce}">
  "use strict";
  try { history.replaceState(null, "", location.pathname); } catch (_) {}
  window.__contextualOAuthComplete = function (state) {
    if (state !== "success" && state !== "error") return;
    var copy = state === "success" ? {
      badge: "連結成功",
      title: "Google Drive 已連結",
      description: "帳號已驗證，授權已安全儲存在本機。你現在可以使用 Google Drive 自動備份。",
      next: "回到 Contextual Language Learning 側邊欄，即可看到已連結的 Google 帳號。",
      footnote: "可關閉此分頁，返回側邊欄。",
      pageTitle: "Google Drive 已連結 · Contextual Language Learning"
    } : {
      badge: "連結未完成",
      title: "無法完成 Google 帳號連結",
      description: "授權過程未能完成。你的本地教材不受影響。",
      next: "請返回 Contextual Language Learning 側邊欄查看具體錯誤，再重新連結。",
      footnote: "返回側邊欄查看錯誤與重新連結方式。",
      pageTitle: "Google Drive 連結失敗 · Contextual Language Learning"
    };
    document.body.dataset.state = state;
    document.getElementById("oauth-badge").textContent = copy.badge;
    document.getElementById("oauth-title").textContent = copy.title;
    document.getElementById("oauth-description").textContent = copy.description;
    document.getElementById("oauth-next-step").textContent = copy.next;
    document.getElementById("oauth-footnote").textContent = copy.footnote;
    document.title = copy.pageTitle;
  };
</script>
`;
}

/** Append after token exchange and Keychain storage, then end the response. */
export function oauthCallbackPageEnd(nonce: string, outcome: OAuthCallbackOutcome): string {
  const safeNonce = checkedNonce(nonce);
  return `<script nonce="${safeNonce}">window.__contextualOAuthComplete("${outcome}");</script></body></html>`;
}

export function oauthCallbackHeaders(nonce: string): Record<string, string> {
  const safeNonce = checkedNonce(nonce);
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    Connection: "close",
    "Content-Security-Policy": [
      "default-src 'none'",
      "script-src 'nonce-" + safeNonce + "'",
      "style-src 'nonce-" + safeNonce + "'",
      "img-src data:",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
      "connect-src 'none'",
    ].join("; "),
  };
}
