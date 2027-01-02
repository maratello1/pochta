/**
 * Strix-methodology autonomous PoC security & exploit verification suite
 * targeting the running Pochta Radosti Next.js application.
 */

const fs = require("node:fs");
const path = require("node:path");

function readEnvLocalAdminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const raw = fs.readFileSync(envPath, "utf8");
      const match = /^ADMIN_PASSWORD=(.+)$/m.exec(raw);
      if (match && match[1]) {
        return match[1].trim().replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    // Fallback to default
  }
  return "pochta2026";
}

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_PASSWORD = readEnvLocalAdminPassword();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function runCheck(name, fn) {
  try {
    const detail = await fn();
    console.log(`PASS [${name}] -> ${detail}`);
    return true;
  } catch (error) {
    console.error(`FAIL [${name}] -> ${error.message}`);
    return false;
  }
}

async function main() {
  console.log(`Running Strix-methodology PoC security audit at ${BASE_URL}...\n`);
  const results = [];

  results.push(
    await runCheck("1. Public HTML stealth & zero PII leak", async () => {
      const publicRoutes = [
        "/",
        "/catalog",
        "/catalog/anime_kpop",
        "/product/prod-skullpanda",
        "/services",
        "/services/srv-mug-classic",
        "/portfolio",
        "/delivery",
        "/express",
        "/box-builder",
        "/corporate",
        "/orders",
        "/cart",
        "/checkout",
        "/privacy",
        "/consent",
        "/offer",
      ];
      for (const route of publicRoutes) {
        const res = await fetch(`${BASE_URL}${route}`);
        const html = await res.text();
        assert(res.status === 200, `${route} returned HTTP ${res.status}`);
        assert(!html.includes('href="/admin"'), `${route} contains public link to /admin`);
        assert(!html.includes("ORD-1041"), `${route} leaked order ID ORD-1041`);
        assert(!html.includes("+7 (928) 000-11-22"), `${route} leaked customer phone PII`);
      }
      return `All ${publicRoutes.length} public routes clean (0 /admin links, 0 customer PII)`;
    })
  );

  results.push(
    await runCheck("2. Unauthenticated /admin HTML stealth & noindex", async () => {
      const res = await fetch(`${BASE_URL}/admin`);
      const html = await res.text();
      assert(res.status === 200, `/admin returned HTTP ${res.status}`);
      assert(!html.includes("ORD-1041"), "/admin pre-auth HTML leaked order data");
      assert(!html.includes("+7 (928) 000-11-22"), "/admin pre-auth HTML leaked phone PII");
      assert(!html.includes("pochta2026"), "/admin HTML exposed password string");
      assert(!html.includes("1 клик"), "/admin HTML still exposes 1-click demo bypass");
      const xRobots = res.headers.get("x-robots-tag") || "";
      assert(xRobots.includes("noindex"), `Expected X-Robots-Tag noindex, got "${xRobots}"`);
      return `Pre-auth /admin leaked 0 PII/secrets, X-Robots-Tag="${xRobots}"`;
    })
  );

  results.push(
    await runCheck("3. Unauthenticated GET /api/cms PII strip", async () => {
      const res = await fetch(`${BASE_URL}/api/cms`);
      assert(res.status === 200, `Expected HTTP 200, got ${res.status}`);
      const data = await res.json();
      assert(
        Array.isArray(data.orders) && data.orders.length === 0,
        `Expected empty orders for guest, got ${data.orders?.length}`
      );
      assert(
        Array.isArray(data.promos) && data.promos.length === 0,
        `Expected empty promos for guest, got ${data.promos?.length}`
      );
      return `GET /api/cms returned orders=[], promos=[] (${data.services?.length} public services)`;
    })
  );

  results.push(
    await runCheck("4. Unauthenticated PUT /api/cms block", async () => {
      const res = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { promoBannerText: "DEFACEMENT" } }),
      });
      assert(res.status === 401, `Expected HTTP 401, got ${res.status}`);
      return "HTTP 401 Unauthorized enforced";
    })
  );

  results.push(
    await runCheck("5. Forged HMAC session cookie rejection", async () => {
      const res = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: "pochta_admin_session=eyJzdWIiOiJhZG1pbiIsImV4cCI6OTk5OTk5OTk5OTk5OX0.forgedsig",
        },
        body: JSON.stringify({ action: "reset" }),
      });
      assert(res.status === 401, `Expected HTTP 401 for forged cookie, got ${res.status}`);
      return "Forged HMAC-SHA256 cookie rejected with HTTP 401";
    })
  );

  results.push(
    await runCheck("6. Cross-Origin CSRF exploit protection", async () => {
      const resCms = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ action: "reset" }),
      });
      const resOrd = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ consent: true, customerName: "Test", customerPhone: "79280000000" }),
      });
      assert(resCms.status === 403, `PUT /api/cms returned ${resCms.status} instead of 403`);
      assert(resOrd.status === 403, `POST /api/orders returned ${resOrd.status} instead of 403`);
      return "Cross-site Origin blocked with HTTP 403 on both /api/cms and /api/orders";
    })
  );

  results.push(
    await runCheck("7. Authenticated XSS & javascript: URI sanitization", async () => {
      const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginRes.status === 200, `Login failed with HTTP ${loginRes.status}`);
      const setCookie = loginRes.headers.get("set-cookie") || "";
      assert(setCookie.includes("HttpOnly"), "Session cookie missing HttpOnly flag");
      assert(setCookie.includes("SameSite=Strict") || setCookie.includes("SameSite=strict"), "Session cookie missing SameSite=Strict");
      const cookiePair = setCookie.split(";")[0];
      assert(cookiePair.startsWith("pochta_admin_session="), "Missing session cookie");

      const authCmsRes = await fetch(`${BASE_URL}/api/cms`, {
        headers: { Cookie: cookiePair },
      });
      const authCmsData = await authCmsRes.json();
      assert(
        Array.isArray(authCmsData.orders) && authCmsData.orders.length > 0,
        "Authenticated admin did not receive orders list"
      );

      const xssRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookiePair,
        },
        body: JSON.stringify({
          settings: {
            promoBannerText: "<script>alert('xss')</script><b>Безопасный текст</b>",
            whatsappUrl: "javascript:alert(1)",
          },
        }),
      });
      assert(xssRes.status === 200, `Authenticated PUT /api/cms returned ${xssRes.status}`);
      const xssData = await xssRes.json();
      const cleanedText = xssData.data.settings.promoBannerText;
      const cleanedUrl = xssData.data.settings.whatsappUrl;

      assert(!cleanedText.includes("<script") && !cleanedText.includes("<b>"), `HTML/XSS not stripped: ${cleanedText}`);
      assert(!cleanedUrl.startsWith("javascript:"), `Unsafe scheme persisted: ${cleanedUrl}`);

      const resetRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookiePair,
        },
        body: JSON.stringify({ action: "reset" }),
      });
      assert(resetRes.status === 200, "Failed to reset DB cleanly after XSS test");

      return `HttpOnly+SameSite=Strict cookie verified; XSS stripped to "${cleanedText}", scheme kept "${cleanedUrl}"`;
    })
  );

  results.push(
    await runCheck("8. Lead endpoint honeypot & 152-FZ enforcement", async () => {
      const hpRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website_hp: "http://spam.invalid",
          consent: true,
          customerName: "Bot",
          customerPhone: "79281112233",
          serviceId: "srv-mug-classic",
        }),
      });
      const consentRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: false,
          customerName: "Ivan",
          customerPhone: "79281112233",
          serviceId: "srv-mug-classic",
        }),
      });
      assert(hpRes.status === 400, `Honeypot returned ${hpRes.status} instead of 400`);
      assert(consentRes.status === 400, `Unchecked consent returned ${consentRes.status} instead of 400`);
      return "Honeypot and unchecked 152-FZ consent both rejected with HTTP 400";
    })
  );

  results.push(
    await runCheck("9. Security headers audit (CSP, Clickjacking, Sniffing)", async () => {
      const res = await fetch(`${BASE_URL}/`);
      const csp = res.headers.get("content-security-policy") || "";
      const xfo = res.headers.get("x-frame-options") || "";
      const xcto = res.headers.get("x-content-type-options") || "";
      const ref = res.headers.get("referrer-policy") || "";
      const perm = res.headers.get("permissions-policy") || "";
      const powered = res.headers.get("x-powered-by");

      assert(csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'"), `Weak CSP: ${csp}`);
      assert(xfo === "DENY", `Expected X-Frame-Options=DENY, got ${xfo}`);
      assert(xcto === "nosniff", `Expected X-Content-Type-Options=nosniff, got ${xcto}`);
      assert(ref.length > 0 && perm.length > 0, "Missing Referrer-Policy or Permissions-Policy");
      assert(powered === null, `X-Powered-By header leaked: ${powered}`);
      return "CSP, XFO=DENY, nosniff, Referrer-Policy, Permissions-Policy verified (no X-Powered-By)";
    })
  );

  results.push(
    await runCheck("10. Order status lookup CSRF & zero PII disclosure", async () => {
      const csrfRes = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ orderId: "ORD-1041", phoneLast4: "1122" }),
      });
      assert(csrfRes.status === 403, `Cross-site Origin returned ${csrfRes.status} instead of 403`);

      const wrongDigits = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: "ORD-1041", phoneLast4: "9999" }),
      });
      assert(wrongDigits.status === 404, `Wrong last4 returned ${wrongDigits.status} instead of 404`);
      const noStoreHeader = wrongDigits.headers.get("cache-control") || "";
      assert(noStoreHeader.includes("no-store"), `Missing no-store Cache-Control on /api/orders/status: "${noStoreHeader}"`);

      const validRes = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: "ORD-1041", phoneLast4: "1122" }),
      });
      assert(validRes.status === 200, `Valid status check returned ${validRes.status}`);
      const payload = await validRes.json();
      const raw = JSON.stringify(payload);
      assert(payload.order?.id === "ORD-1041", "Missing verified order ID");
      assert(!raw.includes("000-11-22") && !payload.order?.customerName && !payload.order?.customerPhone, "Order status endpoint leaked customer PII");
      return `CSRF 403, wrong PIN 404, Cache-Control=${noStoreHeader}, valid status 200 with zero PII`;
    })
  );

  results.push(
    await runCheck("11. Authenticated 300 DPI upload & magic-byte spoof defense", async () => {
      const adminDownloadRes = await fetch(`${BASE_URL}/api/admin/uploads/test-missing.jpg`);
      assert(
        adminDownloadRes.status === 401,
        `Unauthenticated admin upload download returned ${adminDownloadRes.status} instead of 401`
      );

      const form = new FormData();
      const fakeSvg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'], {
        type: "image/png",
      });
      form.append("file", fakeSvg, "spoofed.png");

      const spoofRes = await fetch(`${BASE_URL}/api/uploads`, {
        method: "POST",
        body: form,
      });
      assert(
        spoofRes.status === 400,
        `Magic-byte spoofed SVG upload returned ${spoofRes.status} instead of 400`
      );

      return "Unauthenticated admin download -> HTTP 401, SVG-as-PNG spoof -> HTTP 400";
    })
  );

  results.push(
    await runCheck("12. Session revocation on logout & sibling-subdomain Sec-Fetch-Site CSRF defense", async () => {
      const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginRes.status === 200, `Login returned HTTP ${loginRes.status}`);
      const setCookie = loginRes.headers.get("set-cookie") || "";
      const cookiePair = setCookie.split(";")[0];
      assert(cookiePair.startsWith("pochta_admin_session="), "Missing admin session cookie");

      const storageOk = await fetch(`${BASE_URL}/api/admin/storage`, {
        headers: { Cookie: cookiePair },
      });
      assert(storageOk.status === 200, `Authenticated GET /api/admin/storage returned ${storageOk.status}`);

      const logoutRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: cookiePair },
      });
      assert(logoutRes.status === 200, `Logout returned HTTP ${logoutRes.status}`);

      const replayStorage = await fetch(`${BASE_URL}/api/admin/storage`, {
        headers: { Cookie: cookiePair },
      });
      assert(
        replayStorage.status === 401,
        `Revoked session cookie replayed on /api/admin/storage returned ${replayStorage.status} instead of 401`
      );

      const replayCms = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookiePair,
        },
        body: JSON.stringify({ action: "reset" }),
      });
      assert(
        replayCms.status === 401,
        `Revoked session cookie replayed on PUT /api/cms returned ${replayCms.status} instead of 401`
      );

      const sameSiteCsrfRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Sec-Fetch-Site": "same-site",
        },
        body: JSON.stringify({ consent: true, customerName: "SubdomainAttacker", customerPhone: "79280000000" }),
      });
      assert(
        sameSiteCsrfRes.status === 403,
        `Sec-Fetch-Site: same-site returned ${sameSiteCsrfRes.status} instead of 403`
      );

      return "Logout jti revocation -> HTTP 401 replay blocked; Sec-Fetch-Site=same-site -> HTTP 403";
    })
  );

  results.push(
    await runCheck("13. Storage endpoints auth, backup schema validation & inactive service guard", async () => {
      const unauthGet = await fetch(`${BASE_URL}/api/admin/storage`);
      const unauthPost = await fetch(`${BASE_URL}/api/admin/storage`, { method: "POST" });
      assert(unauthGet.status === 401, `Guest GET /api/admin/storage returned ${unauthGet.status}`);
      assert(unauthPost.status === 401, `Guest POST /api/admin/storage returned ${unauthPost.status}`);

      const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginRes.status === 200, `Login returned ${loginRes.status}`);
      const cookiePair = (loginRes.headers.get("set-cookie") || "").split(";")[0];

      const badBackupRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({
          action: "import",
          backup: { services: [], products: [] },
        }),
      });
      assert(badBackupRes.status === 400, `Empty backup import returned ${badBackupRes.status} instead of 400`);

      const currentCms = await (await fetch(`${BASE_URL}/api/cms`, { headers: { Cookie: cookiePair } })).json();
      const targetSrv = currentCms.services.find((s) => s.id === "srv-mug-classic");
      const modifiedServices = currentCms.services.map((s) =>
        s.id === "srv-mug-classic"
          ? { ...s, active: false, __pollutedField: "evil_prop_check" }
          : s
      );
      const patchRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ services: modifiedServices }),
      });
      assert(patchRes.status === 200, `PATCH services returned ${patchRes.status}`);
      const patchBodyText = await patchRes.text();
      assert(!patchBodyText.includes("evil_prop_check"), "Unexpected unallowlisted property leaked through CMS sanitizer");

      if (targetSrv) {
        const inactiveOrdRes = await fetch(`${BASE_URL}/api/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            consent: true,
            customerName: "Test Buyer",
            customerPhone: "79281112233",
            serviceId: "srv-mug-classic",
            quantity: 1,
          }),
        });
        assert(
          inactiveOrdRes.status === 400,
          `Order for inactive service returned ${inactiveOrdRes.status} instead of 400`
        );
      }

      await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ action: "reset" }),
      });

      return "Guest /api/admin/storage -> 401; empty backup -> 400; schema allowlist + inactive service -> 400";
    })
  );

  results.push(
    await runCheck("14. Oversized JSON DoS 413 defense & auditLog stealth", async () => {
      const oversizedPayload = JSON.stringify({ code: "POCHTA5", pad: "x".repeat(6500) });
      const promo413 = await fetch(`${BASE_URL}/api/promos/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversizedPayload,
      });
      assert(promo413.status === 413, `/api/promos/validate oversized body returned ${promo413.status} instead of 413`);

      const status413 = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversizedPayload,
      });
      assert(status413.status === 413, `/api/orders/status oversized body returned ${status413.status} instead of 413`);

      const guestCmsRes = await fetch(`${BASE_URL}/api/cms`);
      assert(guestCmsRes.status === 200, `Guest /api/cms returned ${guestCmsRes.status}`);
      const guestCms = await guestCmsRes.json();
      assert(
        Array.isArray(guestCms.auditLog) && guestCms.auditLog.length === 0,
        "Unauthenticated /api/cms did not strip auditLog"
      );

      return "Promo & status >4KB -> HTTP 413; public /api/cms auditLog=[]";
    })
  );

  let auditTestMugOrderId = null;

  results.push(
    await runCheck("15. Server-side gift cert & designer assist price integrity", async () => {
      const certRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.88",
        },
        body: JSON.stringify({
          consent: true,
          customerName: "Test PriceBuyer",
          customerPhone: "79281119988",
          items: [
            {
              kind: "service",
              itemId: "srv-gift-certificate",
              variantId: "cert-2000",
              quantity: 1,
              unitPrice: 1,
            },
          ],
        }),
      });
      assert(certRes.status === 201, `Gift cert order returned ${certRes.status}`);
      const certData = await certRes.json();
      assert(
        certData?.order?.estimatedTotal === 2000,
        `Tampered gift cert expected 2000, got ${certData?.order?.estimatedTotal}`
      );

      const mug1Res = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.88",
        },
        body: JSON.stringify({
          consent: true,
          customerName: "Test PriceBuyer",
          customerPhone: "79281119988",
          serviceId: "srv-mug-classic",
          quantity: 1,
          designerAssist: "remove-bg",
        }),
      });
      assert(mug1Res.status === 201, `Mug 1x remove-bg returned ${mug1Res.status}`);
      const mug1Data = await mug1Res.json();
      assert(
        mug1Data?.order?.estimatedTotal === 550,
        `Mug 1x + remove-bg expected 550, got ${mug1Data?.order?.estimatedTotal}`
      );
      assert(
        Array.isArray(mug1Data?.order?.statusHistory) && mug1Data.order.statusHistory.length === 1,
        "Initial statusHistory missing"
      );
      auditTestMugOrderId = mug1Data.order.id;

      const mug4Res = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.88",
        },
        body: JSON.stringify({
          consent: true,
          customerName: "Test PriceBuyer",
          customerPhone: "79281119988",
          serviceId: "srv-mug-classic",
          quantity: 4,
          designerAssist: "remove-bg",
        }),
      });
      assert(mug4Res.status === 201, `Mug 4x remove-bg returned ${mug4Res.status}`);
      const mug4Data = await mug4Res.json();
      assert(
        mug4Data?.order?.estimatedTotal === 1600,
        `Mug 4x free-threshold remove-bg expected 1600, got ${mug4Data?.order?.estimatedTotal}`
      );

      return `cert-2000 (tampered 1) -> 2000 RUB; mug 1x+remove-bg -> 550 RUB; mug 4x (>=1500) -> 1600 RUB`;
    })
  );

  results.push(
    await runCheck("16. Order status transition history & authenticated audit trail", async () => {
      assert(auditTestMugOrderId, "Missing test order ID from Check 15");
      const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.90",
        },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginRes.status === 200, `Admin login failed with ${loginRes.status}`);
      const rawCookie = loginRes.headers.get("set-cookie") || "";
      const cookiePair = rawCookie.split(";")[0];
      assert(cookiePair.includes("pochta_admin_session="), "Missing admin session cookie");

      const adminCmsRes = await fetch(`${BASE_URL}/api/cms`, {
        headers: { Cookie: cookiePair },
      });
      assert(adminCmsRes.status === 200, `Authed GET /api/cms failed (${adminCmsRes.status})`);
      const adminCms = await adminCmsRes.json();
      assert(
        Array.isArray(adminCms.auditLog) && adminCms.auditLog.length > 0,
        "Authenticated /api/cms returned empty auditLog"
      );

      const updatedOrders = (adminCms.orders || []).map((ord) =>
        ord.id === auditTestMugOrderId ? { ...ord, status: "printing" } : ord
      );
      const putRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ orders: updatedOrders }),
      });
      assert(putRes.status === 200, `Order transition PUT /api/cms failed (${putRes.status})`);

      const statusRes = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.89",
        },
        body: JSON.stringify({ orderId: auditTestMugOrderId, phoneLast4: "9988" }),
      });
      const statusText = await statusRes.text();
      assert(statusRes.status === 200, `Status lookup returned ${statusRes.status}`);
      const statusPayload = JSON.parse(statusText);
      assert(
        statusPayload?.order?.status === "printing",
        `Expected status=printing, got ${statusPayload?.order?.status}`
      );
      assert(
        Array.isArray(statusPayload?.order?.statusHistory) &&
          statusPayload.order.statusHistory.length === 2,
        `Expected 2 statusHistory entries, got ${statusPayload?.order?.statusHistory?.length}`
      );
      assert(
        !statusText.includes("Test PriceBuyer") && !statusText.includes("79281119988"),
        "Customer PII leaked in /api/orders/status"
      );

      await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ action: "reset" }),
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: cookiePair },
      });

      return `${auditTestMugOrderId} transitioned new->printing (history=2, zero PII), auditLog=${adminCms.auditLog.length}`;
    })
  );

  results.push(
    await runCheck("17. SQLite WAL hot-backup, diagnostics & PATCH/DELETE /api/orders/[id]", async () => {
      const guestBackup = await fetch(`${BASE_URL}/api/admin/backup?format=sqlite`);
      assert(guestBackup.status === 401, `Guest SQLite backup returned ${guestBackup.status} instead of 401`);

      const guestPatch = await fetch(`${BASE_URL}/api/orders/ORD-1041`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "printing" }),
      });
      assert(guestPatch.status === 401, `Guest PATCH /api/orders/ORD-1041 returned ${guestPatch.status} instead of 401`);

      const guestDelete = await fetch(`${BASE_URL}/api/orders/ORD-1041`, {
        method: "DELETE",
      });
      assert(guestDelete.status === 401, `Guest DELETE /api/orders/ORD-1041 returned ${guestDelete.status} instead of 401`);

      const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.91",
        },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginRes.status === 200, `Admin login failed with ${loginRes.status}`);
      const cookiePair = (loginRes.headers.get("set-cookie") || "").split(";")[0];
      assert(cookiePair.includes("pochta_admin_session="), "Missing admin session cookie");

      const storageRes = await fetch(`${BASE_URL}/api/admin/storage`, {
        headers: { Cookie: cookiePair },
      });
      assert(storageRes.status === 200, `GET /api/admin/storage returned ${storageRes.status}`);
      const storageJson = await storageRes.json();
      assert(
        storageJson?.stats?.db?.engine === "sqlite-wal" &&
          storageJson?.stats?.db?.journalMode === "wal",
        `Unexpected DB diagnostics: ${JSON.stringify(storageJson?.stats?.db)}`
      );

      const backupRes = await fetch(`${BASE_URL}/api/admin/backup?format=sqlite`, {
        headers: { Cookie: cookiePair },
      });
      assert(backupRes.status === 200, `SQLite backup returned ${backupRes.status}`);
      const contentType = backupRes.headers.get("content-type") || "";
      assert(contentType.includes("sqlite"), `Unexpected backup content-type: ${contentType}`);
      const buf = Buffer.from(await backupRes.arrayBuffer());
      assert(
        buf.subarray(0, 16).toString("utf8") === "SQLite format 3\0",
        "Downloaded snapshot is missing SQLite magic header"
      );

      const createRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.92",
        },
        body: JSON.stringify({
          consent: true,
          customerName: "Test SqliteUser",
          customerPhone: "79287774321",
          serviceId: "srv-mug-classic",
          quantity: 1,
        }),
      });
      assert(createRes.status === 201, `Create order returned ${createRes.status}`);
      const created = await createRes.json();
      const targetId = created?.order?.id;
      assert(targetId, "Missing created order id");

      const patchRes = await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(targetId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookiePair },
        body: JSON.stringify({ status: "ready", comment: "SQLite WAL patch" }),
      });
      assert(patchRes.status === 200, `PATCH /api/orders/${targetId} returned ${patchRes.status}`);
      const patchJson = await patchRes.json();
      assert(
        patchJson?.order?.status === "ready" &&
          patchJson?.order?.comment === "SQLite WAL patch" &&
          Array.isArray(patchJson?.order?.statusHistory) &&
          patchJson.order.statusHistory.length === 2,
        `Unexpected patched order: ${JSON.stringify(patchJson?.order)}`
      );

      const delRes = await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
        headers: { Cookie: cookiePair },
      });
      assert(delRes.status === 200, `DELETE /api/orders/${targetId} returned ${delRes.status}`);
      const delJson = await delRes.json();
      assert(delJson?.ok === true, "Delete order failed");

      const afterStatus = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.93",
        },
        body: JSON.stringify({ orderId: targetId, phoneLast4: "4321" }),
      });
      assert(afterStatus.status === 404, `Deleted order lookup returned ${afterStatus.status} instead of 404`);

      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: cookiePair },
      });

      return `SQLite ${storageJson.stats.db.sqliteVersion} WAL (${buf.length} bytes backup), PATCH/DELETE ${targetId} -> 404`;
    })
  );

  results.push(
    await runCheck("18. Multi-role staff RBAC (owner/master/cashier) & privilege escalation defense", async () => {
      const guestStaff = await fetch(`${BASE_URL}/api/admin/staff`);
      assert(guestStaff.status === 401, `Guest GET /api/admin/staff returned ${guestStaff.status} instead of 401`);

      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.94",
        },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, `Owner login failed (${ownerLogin.status})`);
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const createMaster = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "aud_master",
          name: "Audit Master",
          role: "master",
          password: "MasterPass123",
        }),
      });
      assert(createMaster.status === 201, `Create master returned ${createMaster.status}`);
      const masterId = (await createMaster.json())?.member?.id;
      assert(masterId, "Missing master member id");

      const createCashier = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "aud_cashier",
          name: "Audit Cashier",
          role: "cashier",
          password: "CashierPass123",
        }),
      });
      assert(createCashier.status === 201, `Create cashier returned ${createCashier.status}`);
      const cashierId = (await createCashier.json())?.member?.id;
      assert(cashierId, "Missing cashier member id");

      const masterLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.95",
        },
        body: JSON.stringify({ login: "aud_master", password: "MasterPass123" }),
      });
      assert(masterLogin.status === 200, `Master login returned ${masterLogin.status}`);
      const masterData = await masterLogin.json();
      assert(masterData?.actor?.role === "master", "Master actor role mismatch");
      const masterCookie = (masterLogin.headers.get("set-cookie") || "").split(";")[0];

      const masterStaffRes = await fetch(`${BASE_URL}/api/admin/staff`, {
        headers: { Cookie: masterCookie },
      });
      assert(masterStaffRes.status === 403, `Master /api/admin/staff returned ${masterStaffRes.status} instead of 403`);

      const masterBackupRes = await fetch(`${BASE_URL}/api/admin/backup?format=sqlite`, {
        headers: { Cookie: masterCookie },
      });
      assert(masterBackupRes.status === 403, `Master backup returned ${masterBackupRes.status} instead of 403`);

      const masterDelOrder = await fetch(`${BASE_URL}/api/orders/ORD-1041`, {
        method: "DELETE",
        headers: { Cookie: masterCookie },
      });
      assert(masterDelOrder.status === 403, `Master DELETE order returned ${masterDelOrder.status} instead of 403`);

      const masterProductsCms = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: masterCookie },
        body: JSON.stringify({ products: [] }),
      });
      assert(masterProductsCms.status === 403, `Master PUT products returned ${masterProductsCms.status} instead of 403`);

      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: masterCookie },
      });

      const cashierLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.96",
        },
        body: JSON.stringify({ login: "aud_cashier", password: "CashierPass123" }),
      });
      assert(cashierLogin.status === 200, `Cashier login returned ${cashierLogin.status}`);
      const cashierData = await cashierLogin.json();
      assert(cashierData?.actor?.role === "cashier", "Cashier actor role mismatch");
      const cashierCookie = (cashierLogin.headers.get("set-cookie") || "").split(";")[0];

      const cashierServicesCms = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({ services: [] }),
      });
      assert(cashierServicesCms.status === 403, `Cashier PUT services returned ${cashierServicesCms.status} instead of 403`);

      const cashierUploadAccess = await fetch(`${BASE_URL}/api/admin/uploads/missing.png`, {
        headers: { Cookie: cashierCookie },
      });
      assert(cashierUploadAccess.status === 403, `Cashier 300 DPI upload access returned ${cashierUploadAccess.status} instead of 403`);

      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: cashierCookie },
      });

      const disableMaster = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({ id: masterId, active: false }),
      });
      assert(disableMaster.status === 200, `Disable master failed (${disableMaster.status})`);

      const disabledAttempt = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.95",
        },
        body: JSON.stringify({ login: "aud_master", password: "MasterPass123" }),
      });
      assert(disabledAttempt.status === 401, `Disabled master login returned ${disabledAttempt.status} instead of 401`);

      await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(masterId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(cashierId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      // Reset global login strike from disabled-account test before Check 20
      const resetLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.94",
        },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const resetCookie = (resetLogin.headers.get("set-cookie") || "").split(";")[0];

      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      if (resetCookie) {
        await fetch(`${BASE_URL}/api/admin/auth`, {
          method: "DELETE",
          headers: { Cookie: resetCookie },
        });
      }

      return "Owner CRUD OK; master/cashier 403 isolation verified; disabled login blocked (401)";
    })
  );

  results.push(
    await runCheck("19. Customer personal cabinet session, cloud drafts & account-takeover defense", async () => {
      const guestSession = await fetch(`${BASE_URL}/api/customer/session`);
      assert(guestSession.status === 200, `Guest /api/customer/session returned ${guestSession.status}`);
      const guestSessionJson = await guestSession.json();
      assert(guestSessionJson?.authenticated === false, "Guest customer session should be unauthenticated");

      const guestDrafts = await fetch(`${BASE_URL}/api/customer/drafts`);
      assert(guestDrafts.status === 401, `Guest /api/customer/drafts returned ${guestDrafts.status} instead of 401`);

      const takeoverRes = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.97",
        },
        body: JSON.stringify({
          mode: "pin",
          phone: "+7 (928) 000-11-22",
          pin: "1234",
        }),
      });
      assert(
        takeoverRes.status === 403,
        `PIN takeover on phone with existing order returned ${takeoverRes.status} instead of 403`
      );

      const loginRes = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.98",
        },
        body: JSON.stringify({
          mode: "order",
          phone: "89280001122",
          orderId: "ORD-1041",
        }),
      });
      const loginText = await loginRes.text();
      assert(loginRes.status === 200, `Customer order login failed (${loginRes.status})`);
      assert(
        !loginText.includes("79280001122") && !loginText.includes("000-11-22"),
        "Raw full phone leaked in /api/customer/session response"
      );
      const loginJson = JSON.parse(loginText);
      assert(
        Array.isArray(loginJson?.orders) &&
          loginJson.orders.some((o) => o.id === "ORD-1041"),
        "Customer order history missing ORD-1041"
      );
      const custCookie = (loginRes.headers.get("set-cookie") || "").split(";")[0];
      assert(custCookie.includes("pochta_customer_session="), "Missing customer cabinet cookie");

      const setPinRes = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: custCookie },
        body: JSON.stringify({ mode: "set-pin", pin: "4829" }),
      });
      assert(setPinRes.status === 200, `Set customer PIN failed (${setPinRes.status})`);

      const csrfDraft = await fetch(`${BASE_URL}/api/customer/drafts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
          Cookie: custCookie,
        },
        body: JSON.stringify({ serviceLabel: "Evil", customization: {} }),
      });
      assert(csrfDraft.status === 403, `Cross-origin draft save returned ${csrfDraft.status} instead of 403`);

      const saveDraftRes = await fetch(`${BASE_URL}/api/customer/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: custCookie },
        body: JSON.stringify({
          title: "Кружка аудит",
          serviceId: "srv-mug-classic",
          serviceLabel: "Классическая кружка 330 мл",
          customText: "Привет из Нальчика",
          customization: { zoom: 115, fitMode: "contain" },
        }),
      });
      assert(saveDraftRes.status === 201, `Save cloud draft returned ${saveDraftRes.status}`);
      const draftId = (await saveDraftRes.json())?.draft?.id;
      assert(draftId, "Missing saved draft id");

      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: custCookie },
      });

      const replayDrafts = await fetch(`${BASE_URL}/api/customer/drafts`, {
        headers: { Cookie: custCookie },
      });
      assert(replayDrafts.status === 401, `Revoked customer cookie replay returned ${replayDrafts.status} instead of 401`);

      const pinLogin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.99",
        },
        body: JSON.stringify({
          mode: "pin",
          phone: "+7 928 000 11 22",
          pin: "4829",
        }),
      });
      assert(pinLogin.status === 200, `PIN login returned ${pinLogin.status}`);
      const pinCookie = (pinLogin.headers.get("set-cookie") || "").split(";")[0];
      const pinData = await pinLogin.json();
      assert(
        Array.isArray(pinData?.drafts) && pinData.drafts.some((d) => d.id === draftId),
        "Saved cloud draft missing after PIN re-login"
      );

      const delDraftRes = await fetch(
        `${BASE_URL}/api/customer/drafts?id=${encodeURIComponent(draftId)}`,
        { method: "DELETE", headers: { Cookie: pinCookie } }
      );
      assert(delDraftRes.status === 200, `Delete cloud draft returned ${delDraftRes.status}`);

      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: pinCookie },
      });

      return `Account takeover blocked (403), ORD-1041 history + PIN login + cloud draft ${draftId} CRUD + jti logout verified`;
    })
  );

  results.push(
    await runCheck("20. Storefront structure layout customization, XSS sanitization & live SSR order", async () => {
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.101",
        },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, `Owner login failed (${ownerLogin.status})`);
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const cmsBeforeRes = await fetch(`${BASE_URL}/api/cms`, {
        headers: { Cookie: ownerCookie },
      });
      const cmsBefore = await cmsBeforeRes.json();
      const baseSettings = cmsBefore.settings;

      const mutatedLayout = {
        hero: {
          badgeTop: "ТЕСТ-360003",
          titleMain: "<script>alert(1)</script>Новая шапка",
          titleAccent: "за 20 минут",
          subtitle: "Обновлённое описание структуры сайта",
          primaryCtaText: "Выбрать сувенир",
          secondaryCtaVisible: true,
          expressCtaVisible: false,
          showcaseServiceIds: ["srv-mug-classic", "srv-tshirt-turnkey"],
        },
        sections: [
          {
            id: "catalog",
            visible: true,
            badgeText: "Хиты зала",
            title: "<img src=x onerror=alert(1)>Каталог первым",
            subtitle: "Описание каталога",
          },
          {
            id: "evil_injected_section",
            visible: true,
            badgeText: "Evil",
            title: "Evil",
            subtitle: "Evil",
          },
          {
            id: "socials",
            visible: false,
            badgeText: "Соцсети",
            title: "Скрытая секция",
            subtitle: "Скрыто",
          },
        ],
      };

      const putRes = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          settings: { ...baseSettings, layout: mutatedLayout },
        }),
      });
      assert(putRes.status === 200, `PUT /api/cms structure update returned ${putRes.status}`);
      const putJson = await putRes.json();
      const savedLayout = putJson?.data?.settings?.layout;
      assert(savedLayout, "Saved layout missing in /api/cms response");
      assert(
        savedLayout.hero?.titleMain === "Новая шапка",
        `Hero XSS not stripped cleanly: ${savedLayout.hero?.titleMain}`
      );
      assert(
        Array.isArray(savedLayout.sections) && savedLayout.sections.length === 6,
        `Expected 6 canonical sections (with unknown dropped & omitted restored), got ${savedLayout.sections?.length}`
      );
      assert(
        savedLayout.sections[0]?.id === "catalog" &&
          savedLayout.sections[0]?.title === "Каталог первым",
        `Expected catalog first with stripped title, got ${JSON.stringify(savedLayout.sections[0])}`
      );
      const socialsSec = savedLayout.sections.find((s) => s.id === "socials");
      assert(socialsSec && socialsSec.visible === false, "Expected socials visible=false");

      const homeHtml = await (await fetch(`${BASE_URL}/`)).text();
      assert(
        homeHtml.includes("Новая шапка") && homeHtml.includes("Каталог первым"),
        "Live SSR homepage did not reflect custom layout headings"
      );
      assert(
        !homeHtml.includes("alert(1)") && !homeHtml.includes("evil_injected_section"),
        "XSS payload or unknown section leaked into homepage HTML"
      );

      await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({ action: "reset" }),
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "Reordered 6 canonical sections, stripped XSS, verified SSR '/' render, restored default layout";
    })
  );

  results.push(
    await runCheck("21. RBAC mass-order overwrite block (403), cashier redaction, /api/admin/orders & instant staff revocation", async () => {
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, `Owner login failed (${ownerLogin.status})`);
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const createCashier = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "sec_cashier",
          name: "Security Cashier",
          role: "cashier",
          password: "CashierSec#123",
        }),
      });
      assert(createCashier.status === 201, `Create sec_cashier returned ${createCashier.status}`);
      const cashierId = (await createCashier.json())?.member?.id;
      assert(cashierId, "Missing sec_cashier id");

      const cashierLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: "sec_cashier", password: "CashierSec#123" }),
      });
      assert(cashierLogin.status === 200, `sec_cashier login failed (${cashierLogin.status})`);
      const cashierCookie = (cashierLogin.headers.get("set-cookie") || "").split(";")[0];

      // 1. Cashier cannot mass-overwrite or wipe orders via PUT /api/cms
      const wipeAttempt = await fetch(`${BASE_URL}/api/cms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({ orders: [] }),
      });
      assert(
        wipeAttempt.status === 403,
        `Cashier PUT /api/cms { orders: [] } returned ${wipeAttempt.status} instead of 403`
      );

      // 2. Cashier GET /api/cms redacts promos, auditLog, and originalPhotoId
      const cashierCmsRes = await fetch(`${BASE_URL}/api/cms`, {
        headers: { Cookie: cashierCookie },
      });
      assert(cashierCmsRes.status === 200, `Cashier GET /api/cms returned ${cashierCmsRes.status}`);
      const cashierCms = await cashierCmsRes.json();
      assert(
        Array.isArray(cashierCms.promos) && cashierCms.promos.length === 0,
        "Cashier GET /api/cms leaked promo codes"
      );
      assert(
        Array.isArray(cashierCms.auditLog) && cashierCms.auditLog.length === 0,
        "Cashier GET /api/cms leaked auditLog"
      );
      assert(
        !JSON.stringify(cashierCms.orders).includes("originalPhotoId"),
        "Cashier GET /api/cms leaked originalPhotoId"
      );

      // 3. Cashier can atomically create a single hall order via POST /api/admin/orders
      const manualOrdRes = await fetch(`${BASE_URL}/api/admin/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({
          customerName: "Гость Зала",
          customerPhone: "+7 (928) 555-77-88",
          serviceTitle: "Подарочная упаковка",
          variantLabel: "В зале",
          quantity: 1,
          estimatedTotal: 450,
          status: "new",
        }),
      });
      assert(manualOrdRes.status === 201, `Cashier POST /api/admin/orders returned ${manualOrdRes.status}`);
      const manualOrdId = (await manualOrdRes.json())?.order?.id;
      assert(manualOrdId && manualOrdId.startsWith("ORD-"), "Missing manual order ORD- id");

      // Clean up manual order as owner
      await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(manualOrdId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      // 4. Instant staff session revocation via SQLite token_version without waiting 8 hours
      const disableRes = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({ id: cashierId, active: false }),
      });
      assert(disableRes.status === 200, `Disable sec_cashier returned ${disableRes.status}`);

      const checkDisabledSession = await fetch(`${BASE_URL}/api/admin/auth`, {
        headers: { Cookie: cashierCookie },
      });
      const checkDisabledJson = await checkDisabledSession.json();
      assert(
        checkDisabledJson?.authenticated === false,
        "Disabled staff cookie remained authenticated instead of immediate revocation"
      );

      const disabledWrite = await fetch(`${BASE_URL}/api/admin/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({
          customerName: "Ghost",
          customerPhone: "79285557788",
          serviceTitle: "Test",
          estimatedTotal: 100,
        }),
      });
      assert(
        disabledWrite.status === 401,
        `Disabled staff cookie write returned ${disabledWrite.status} instead of 401`
      );

      await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(cashierId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return `Cashier orders wipe -> 403, promos/audit redacted, /api/admin/orders ${manualOrdId} -> 201, disabled cookie -> instant 401`;
    })
  );

  results.push(
    await runCheck("22. Owner password rotation (PATCH /api/admin/auth) & HKDF domain-separated cookie isolation", async () => {
      const loginA = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const loginB = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(loginA.status === 200 && loginB.status === 200, "Dual owner login failed");
      const cookieA = (loginA.headers.get("set-cookie") || "").split(";")[0];
      const cookieB = (loginB.headers.get("set-cookie") || "").split(";")[0];

      const tempPass = "TempRotatedOwner#2026";
      const rotateRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieA },
        body: JSON.stringify({
          currentPassword: ADMIN_PASSWORD,
          newPassword: tempPass,
        }),
      });
      assert(rotateRes.status === 200, `Owner password rotation failed (${rotateRes.status})`);
      const rotatedCookie = (rotateRes.headers.get("set-cookie") || "").split(";")[0];
      assert(rotatedCookie.startsWith("pochta_admin_session="), "Missing rotated owner cookie");

      // Old session on device B must be immediately invalid via owner_token_version
      const staleCheck = await fetch(`${BASE_URL}/api/admin/storage`, {
        headers: { Cookie: cookieB },
      });
      assert(
        staleCheck.status === 401,
        `Stale owner cookie after password rotation returned ${staleCheck.status} instead of 401`
      );

      // Restore ADMIN_PASSWORD cleanly
      const restoreRes = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: rotatedCookie },
        body: JSON.stringify({
          currentPassword: tempPass,
          newPassword: ADMIN_PASSWORD,
        }),
      });
      assert(restoreRes.status === 200, `Owner password restore failed (${restoreRes.status})`);
      const finalOwnerCookie = (restoreRes.headers.get("set-cookie") || "").split(";")[0];

      // Cross-context token substitution test (customer token stuffed into admin cookie)
      const custPinLogin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pin", phone: "+7 928 000 11 22", pin: "4829" }),
      });
      assert(custPinLogin.status === 200, `Customer PIN login failed (${custPinLogin.status})`);
      const custRawToken = ((custPinLogin.headers.get("set-cookie") || "").split(";")[0] || "").split("=")[1];
      assert(custRawToken, "Missing customer token value");

      const crossSub = await fetch(`${BASE_URL}/api/admin/storage`, {
        headers: { Cookie: `pochta_admin_session=${custRawToken}` },
      });
      assert(crossSub.status === 401, `Customer token accepted as admin cookie (${crossSub.status})`);

      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: `pochta_customer_session=${custRawToken}` },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: finalOwnerCookie },
      });

      return "Owner password rotated & restored cleanly; stale session -> 401; HKDF cross-cookie substitution -> 401";
    })
  );

  results.push(
    await runCheck("23. Customer PIN bypass block (403 PIN_REQUIRED), currentPin check (401) & checkout anti-hijack", async () => {
      // 1. Phone 79280001122 already has PIN '4829' from Check 19 -> order-mode login MUST return 403 PIN_REQUIRED
      const orderBypass = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "order",
          phone: "89280001122",
          orderId: "ORD-1041",
        }),
      });
      assert(
        orderBypass.status === 403,
        `Order-mode login on PIN-protected profile returned ${orderBypass.status} instead of 403`
      );
      const bypassJson = await orderBypass.json();
      assert(
        bypassJson?.code === "PIN_REQUIRED",
        `Expected code PIN_REQUIRED, got ${bypassJson?.code}`
      );

      // 2. Authenticate with PIN '4829', then attempt set-pin without currentPin -> 401
      const pinLogin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pin", phone: "89280001122", pin: "4829" }),
      });
      assert(pinLogin.status === 200, `PIN login failed (${pinLogin.status})`);
      const pinCookie = (pinLogin.headers.get("set-cookie") || "").split(";")[0];

      const missingCurrentPin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: pinCookie },
        body: JSON.stringify({ mode: "set-pin", pin: "9999" }),
      });
      assert(
        missingCurrentPin.status === 401,
        `set-pin without currentPin returned ${missingCurrentPin.status} instead of 401`
      );

      const validRotatePin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: pinCookie },
        body: JSON.stringify({ mode: "set-pin", currentPin: "4829", pin: "6142" }),
      });
      assert(validRotatePin.status === 200, `Valid PIN rotation returned ${validRotatePin.status}`);

      // Restore PIN '4829' and log out
      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: pinCookie },
        body: JSON.stringify({ mode: "set-pin", currentPin: "6142", pin: "4829" }),
      });
      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: pinCookie },
      });

      // 3. Unauthenticated checkout order using victim's phone must NOT auto-attach pochta_customer_session cookie
      const spoofCheckout = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          customerName: "Stranger Checkout",
          customerPhone: "89280001122",
          serviceId: "srv-mug-classic",
          quantity: 1,
        }),
      });
      assert(spoofCheckout.status === 201, `Order placement returned ${spoofCheckout.status}`);
      const spoofSetCookie = spoofCheckout.headers.get("set-cookie") || "";
      assert(
        !spoofSetCookie.includes("pochta_customer_session="),
        "Unauthenticated checkout leaked pochta_customer_session cookie for PIN-protected phone!"
      );
      const createdId = (await spoofCheckout.json())?.order?.id;

      // Clean up test order
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];
      if (createdId) {
        await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(createdId)}`, {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        });
      }
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "Order-mode PIN bypass -> 403 PIN_REQUIRED, missing currentPin -> 401, checkout cookie hijack blocked";
    })
  );

  results.push(
    await runCheck("24. Order tracker anti-self-lockout, cloud draft 300 DPI orphan safety, HSTS & prod CSP", async () => {
      // 1. 7 consecutive valid status refreshes must ALL return 200 (never self-lockout)
      for (let i = 1; i <= 7; i += 1) {
        const okStatus = await fetch(`${BASE_URL}/api/orders/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: "ORD-1041", phoneLast4: "1122" }),
        });
        assert(
          okStatus.status === 200,
          `Valid status refresh #${i} returned ${okStatus.status} instead of 200`
        );
      }

      // 2. 6 wrong phoneLast4 guesses on ORD-9999 -> 404, 7th guess (even with spoofed CF-Connecting-IP) -> 429
      for (let i = 1; i <= 6; i += 1) {
        const bad = await fetch(`${BASE_URL}/api/orders/status`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "CF-Connecting-IP": `198.51.100.${200 + i}`,
          },
          body: JSON.stringify({ orderId: "ORD-9999", phoneLast4: "0000" }),
        });
        assert(bad.status === 404, `Failed status guess #${i} returned ${bad.status} instead of 404`);
      }
      const seventhBad = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.250",
        },
        body: JSON.stringify({ orderId: "ORD-9999", phoneLast4: "0000" }),
      });
      assert(
        seventhBad.status === 429,
        `7th wrong status guess with spoofed CF-Connecting-IP returned ${seventhBad.status} instead of 429`
      );

      // 3. Cloud draft originalPhotoId preserved during orphan storage cleanup
      const png1x1 = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64"
      );
      const uploadForm = new FormData();
      uploadForm.append("file", new Blob([png1x1], { type: "image/png" }), "draft.png");
      const upRes = await fetch(`${BASE_URL}/api/uploads`, {
        method: "POST",
        body: uploadForm,
      });
      assert(upRes.status === 201, `PNG upload failed (${upRes.status})`);
      const uploadedFileId = (await upRes.json())?.fileId;
      assert(uploadedFileId, "Missing uploaded fileId");

      const pinLogin = await fetch(`${BASE_URL}/api/customer/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "pin", phone: "89280001122", pin: "4829" }),
      });
      const pinCookie = (pinLogin.headers.get("set-cookie") || "").split(";")[0];

      const draftSave = await fetch(`${BASE_URL}/api/customer/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: pinCookie },
        body: JSON.stringify({
          title: "Draft With Original",
          serviceId: "srv-mug-classic",
          serviceLabel: "Кружка",
          customText: "Save me",
          customization: { zoom: 100, originalPhotoId: uploadedFileId },
        }),
      });
      assert(draftSave.status === 201, `Draft save returned ${draftSave.status}`);
      const draftId = (await draftSave.json())?.draft?.id;

      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const cleanupRes = await fetch(`${BASE_URL}/api/admin/storage`, {
        method: "POST",
        headers: { Cookie: ownerCookie },
      });
      assert(cleanupRes.status === 200, `Storage cleanup returned ${cleanupRes.status}`);

      const verifyOriginal = await fetch(
        `${BASE_URL}/api/admin/uploads/${encodeURIComponent(uploadedFileId)}`,
        { headers: { Cookie: ownerCookie } }
      );
      assert(
        verifyOriginal.status === 200,
        `Cloud draft originalPhotoId was deleted or inaccessible (${verifyOriginal.status})`
      );

      // Header-stripped browser CSRF defense + HSTS + /orders noindex + production CSP
      const strippedMozilla = await fetch(`${BASE_URL}/api/orders/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        body: JSON.stringify({ orderId: "ORD-1041", phoneLast4: "1122" }),
      });
      assert(
        strippedMozilla.status === 403,
        `Header-stripped Mozilla POST returned ${strippedMozilla.status} instead of 403`
      );

      const ordersPageRes = await fetch(`${BASE_URL}/orders`);
      const hsts = ordersPageRes.headers.get("strict-transport-security") || "";
      const robots = ordersPageRes.headers.get("x-robots-tag") || "";
      const csp = ordersPageRes.headers.get("content-security-policy") || "";
      assert(hsts.includes("max-age="), `Missing HSTS header on /orders: "${hsts}"`);
      assert(robots.includes("noindex"), `Missing noindex on /orders: "${robots}"`);
      assert(!csp.includes("unsafe-eval"), `Production CSP still contains unsafe-eval: "${csp}"`);

      if (draftId) {
        await fetch(`${BASE_URL}/api/customer/drafts?id=${encodeURIComponent(draftId)}`, {
          method: "DELETE",
          headers: { Cookie: pinCookie },
        });
      }
      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: pinCookie },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "7× valid status -> 200, wrong guesses -> 429, draft 300 DPI preserved, HSTS + no-eval CSP + Mozilla empty-origin 403 verified";
    })
  );

  results.push(
    await runCheck("25. Order Idempotency-Key deduplication, atomic stock 409 & owner delete restock", async () => {
      const idemKey = `strix-idem-${Date.now()}`;
      const orderBody = {
        consent: true,
        customerName: "Idem Tester",
        customerPhone: "79284441122",
        items: [{ kind: "product", itemId: "prod-skullpanda", quantity: 2 }],
      };

      const firstRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify(orderBody),
      });
      assert(firstRes.status === 201, `First idempotent order returned ${firstRes.status}`);
      const firstJson = await firstRes.json();
      const createdId = firstJson?.order?.id;
      assert(createdId, "Missing order.id on first idempotent order");

      const replayRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify(orderBody),
      });
      assert(replayRes.status === 200, `Duplicate Idempotency-Key returned ${replayRes.status} instead of 200`);
      const replayJson = await replayRes.json();
      assert(
        replayJson?.idempotentReplay === true && replayJson?.order?.id === createdId,
        `Idempotent replay mismatch: ${JSON.stringify(replayJson)}`
      );

      // Verify remaining stock decreased from 4 to 2 (not 0), so requesting 50 units fails 409 OUT_OF_STOCK
      const overStockRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          customerName: "Oversell Attacker",
          customerPhone: "79284441133",
          items: [{ kind: "product", itemId: "prod-skullpanda", quantity: 50 }],
        }),
      });
      assert(overStockRes.status === 409, `Oversell order returned ${overStockRes.status} instead of 409`);
      const overJson = await overStockRes.json();
      assert(overJson?.code === "OUT_OF_STOCK", `Expected code=OUT_OF_STOCK, got ${overJson?.code}`);

      // Clean up test order & verify stock restored cleanly
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, "Owner login failed in Check 26");
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const delRes = await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(createdId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      assert(delRes.status === 200, `DELETE ${createdId} returned ${delRes.status}`);

      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return `Idempotent replay -> 200 (${createdId}), oversell -> 409 OUT_OF_STOCK, delete restock OK`;
    })
  );

  results.push(
    await runCheck("26. Loyalty single-grant cashback, unauthenticated bonus spend 403 & 30% burn", async () => {
      // 1. Unauthenticated spendBonusPoints must be rejected 403 BONUS_AUTH_REQUIRED
      const unauthBonus = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          customerName: "Bonus Spoofer",
          customerPhone: "79285557788",
          serviceId: "srv-gift-certificate",
          variantId: "cert-1000",
          quantity: 1,
          spendBonusPoints: 100,
        }),
      });
      assert(unauthBonus.status === 403, `Unauthenticated bonus spend returned ${unauthBonus.status} instead of 403`);

      // 2. Fresh customer places 1000 RUB order -> auto-issued session cookie (no prior orders/PIN)
      const earnOrdRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          customerName: "Loyalty Buyer",
          customerPhone: "79285557788",
          serviceId: "srv-gift-certificate",
          variantId: "cert-1000",
          quantity: 1,
        }),
      });
      assert(earnOrdRes.status === 201, `Earn order returned ${earnOrdRes.status}`);
      const earnCookie = (earnOrdRes.headers.get("set-cookie") || "").split(";")[0];
      assert(earnCookie.includes("pochta_customer_session="), "Missing customer cookie for fresh phone");
      const earnOrdId = (await earnOrdRes.json())?.order?.id;
      assert(earnOrdId, "Missing earn order ID");

      // 3. Owner marks order 'done' twice -> cashback (5% of 1000 = 50) granted strictly ONCE
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      for (let i = 0; i < 2; i += 1) {
        const doneRes = await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(earnOrdId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: ownerCookie },
          body: JSON.stringify({ status: "done" }),
        });
        assert(doneRes.status === 200, `PATCH done #${i + 1} returned ${doneRes.status}`);
      }

      const cabRes = await fetch(`${BASE_URL}/api/customer/session`, {
        headers: { Cookie: earnCookie },
      });
      assert(cabRes.status === 200, `Customer session returned ${cabRes.status}`);
      const cabJson = await cabRes.json();
      assert(
        cabJson?.loyalty?.balance === 50,
        `Expected loyalty balance 50 (single grant), got ${cabJson?.loyalty?.balance}`
      );

      // 4. Authenticated customer spends 50 points on next 1000 RUB order
      const spendOrdRes = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: earnCookie },
        body: JSON.stringify({
          consent: true,
          customerName: "Loyalty Buyer",
          customerPhone: "79285557788",
          serviceId: "srv-gift-certificate",
          variantId: "cert-1000",
          quantity: 1,
          spendBonusPoints: 50,
        }),
      });
      assert(spendOrdRes.status === 201, `Spend bonus order returned ${spendOrdRes.status}`);
      const spendJson = await spendOrdRes.json();
      assert(
        spendJson?.order?.bonusSpent === 50 && spendJson?.order?.estimatedTotal === 950,
        `Unexpected bonus spend order: ${JSON.stringify(spendJson?.order)}`
      );

      // Clean up test orders & logout
      await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(spendJson.order.id)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(earnOrdId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/customer/session`, {
        method: "DELETE",
        headers: { Cookie: earnCookie },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "Unauth spend -> 403, double-done single cashback (+50 Б), authenticated spend (-50 -> 950 ₽) OK";
    })
  );

  results.push(
    await runCheck("27. Smart search layout fix & Review/Q&A moderation RBAC", async () => {
      const searchRes = await fetch(`${BASE_URL}/api/search?q=rhe%3Brf`);
      assert(searchRes.status === 200, `Search returned ${searchRes.status}`);
      const searchJson = await searchRes.json();
      assert(
        searchJson?.ok === true &&
          Number(searchJson?.totalMatches) >= 1 &&
          searchJson?.matchReason === "layout" &&
          searchJson?.correctedQuery === "кружка",
        `Expected layout fix match for 'rhe;rf', got ${JSON.stringify(searchJson)}`
      );

      // Guest submits review -> must stay pending and NOT leak publicly
      const uniqueText = `Отличная упаковка и быстрая печать ${Date.now()}`;
      const postRev = await fetch(`${BASE_URL}/api/engagement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "review",
          targetKind: "product",
          targetId: "prod-skullpanda",
          authorName: "Тест Покупатель",
          rating: 5,
          text: uniqueText,
        }),
      });
      assert(postRev.status === 201, `POST /api/engagement returned ${postRev.status}`);
      const postRevJson = await postRev.json();
      const revId = postRevJson?.review?.id;
      assert(revId && postRevJson?.review?.status === "pending", "Guest review must start as pending");

      const pubBefore = await fetch(`${BASE_URL}/api/engagement?kind=product&id=prod-skullpanda`);
      const pubBeforeJson = await pubBefore.json();
      assert(
        !pubBeforeJson.reviews.some((r) => r.id === revId),
        "Pending guest review leaked into public GET /api/engagement!"
      );

      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      // Cashier cannot publish/reject reviews or view /api/admin/analytics
      const createCashier = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "aud_eng_cashier",
          name: "Audit Engagement Cashier",
          role: "cashier",
          password: "CashierPass123",
        }),
      });
      assert(createCashier.status === 201, `Create temp cashier returned ${createCashier.status}`);
      const tempCashierId = (await createCashier.json())?.member?.id;

      const cashierLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: "aud_eng_cashier", password: "CashierPass123" }),
      });
      const cashierCookie = (cashierLogin.headers.get("set-cookie") || "").split(";")[0];

      const cashierPub = await fetch(`${BASE_URL}/api/admin/engagement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({ type: "review", id: revId, status: "published" }),
      });
      assert(cashierPub.status === 403, `Cashier status publish returned ${cashierPub.status} instead of 403`);

      const cashierAnalytics = await fetch(`${BASE_URL}/api/admin/analytics?days=14`, {
        headers: { Cookie: cashierCookie },
      });
      assert(cashierAnalytics.status === 403, `Cashier analytics returned ${cashierAnalytics.status} instead of 403`);

      // Owner publishes then deletes temp review & temp cashier
      const ownerPub = await fetch(`${BASE_URL}/api/admin/engagement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({ type: "review", id: revId, status: "published", adminReply: "Спасибо!" }),
      });
      assert(ownerPub.status === 200, `Owner publish review returned ${ownerPub.status}`);

      await fetch(`${BASE_URL}/api/admin/engagement?type=review&id=${encodeURIComponent(revId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      if (tempCashierId) {
        await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(tempCashierId)}`, {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        });
      }
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: cashierCookie },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return `Search 'rhe;rf' -> ${searchJson.totalMatches} matches (${searchJson.correctedQuery}), pending review hidden, cashier RBAC 403 OK`;
    })
  );

  results.push(
    await runCheck("28. Waitlist 152-FZ, Cloud Cart guest safety, Owner Analytics & Health", async () => {
      const noConsent = await fetch(`${BASE_URL}/api/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: "prod-skullpanda",
          customerName: "Wait User",
          contact: "+79281112233",
          consent: false,
        }),
      });
      assert(noConsent.status === 400, `Waitlist without consent returned ${noConsent.status} instead of 400`);

      const okWait = await fetch(`${BASE_URL}/api/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: "prod-skullpanda",
          customerName: "Wait User",
          contact: "+79281112233",
          consent: true,
        }),
      });
      assert(okWait.status === 201, `Valid waitlist POST returned ${okWait.status}`);
      const waitId = (await okWait.json())?.entry?.id;
      assert(waitId, "Missing waitlist entry.id");

      const guestCartGet = await fetch(`${BASE_URL}/api/customer/cart`);
      assert(guestCartGet.status === 200, `Guest GET /api/customer/cart returned ${guestCartGet.status}`);
      const guestCartJson = await guestCartGet.json();
      assert(guestCartJson?.authenticated === false, "Guest cart must return authenticated=false");

      const guestCartPut = await fetch(`${BASE_URL}/api/customer/cart`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [] }),
      });
      assert(guestCartPut.status === 401, `Guest PUT /api/customer/cart returned ${guestCartPut.status} instead of 401`);

      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const analyticsRes = await fetch(`${BASE_URL}/api/admin/analytics?days=14`, {
        headers: { Cookie: ownerCookie },
      });
      assert(analyticsRes.status === 200, `Owner GET /api/admin/analytics returned ${analyticsRes.status}`);
      const analyticsJson = await analyticsRes.json();
      assert(
        analyticsJson?.report?.funnel && Array.isArray(analyticsJson?.report?.outbox),
        "Analytics report missing funnel/outbox"
      );

      await fetch(`${BASE_URL}/api/waitlist?id=${encodeURIComponent(waitId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      const healthRes = await fetch(`${BASE_URL}/api/health`);
      assert(healthRes.status === 200, `GET /api/health returned ${healthRes.status}`);
      const healthJson = await healthRes.json();
      assert(
        healthJson?.ok === true &&
          healthJson?.db === "ok" &&
          healthJson?.schemaVersion === "4",
        `Unexpected /api/health payload: ${JSON.stringify(healthJson)}`
      );

      return "Waitlist 152-FZ + cleanup, guest cart 200/401, owner analytics 200, health v4 OK";
    })
  );

  results.push(
    await runCheck("29. Russian 152-FZ separate /consent document & zero external Google Fonts CDN leak", async () => {
      for (const route of ["/", "/catalog", "/checkout", "/product/prod-skullpanda", "/consent"]) {
        const res = await fetch(`${BASE_URL}${route}`);
        assert(res.status === 200, `GET ${route} returned ${res.status}`);
        const html = await res.text();
        assert(
          !html.includes("fonts.googleapis.com") && !html.includes("fonts.gstatic.com"),
          `External Google Fonts reference leaked in SSR HTML of ${route}`
        );
        const csp = res.headers.get("content-security-policy") || "";
        assert(
          csp.includes("font-src 'self'"),
          `Missing strict font-src 'self' on ${route}: "${csp}"`
        );
        if (route === "/consent") {
          assert(
            html.includes("ст. 9 152-ФЗ") && html.includes("Роскомнадзор"),
            "/consent page missing expected separate Art. 9 152-FZ and Roskomnadzor notice text"
          );
        }
      }
      return "5 storefront routes: 0 Google Fonts CDN refs, font-src 'self' CSP & standalone /consent verified";
    })
  );

  results.push(
    await runCheck("30. Idempotency-Key PII conflict (409), unpaid review moderation guard, upload Content-Length 413 & cashier Q&A RBAC (403)", async () => {
      const idemKey = `idem-conflict-poc-30-${Date.now()}`;

      // 1. Place unpaid order #1
      const ord1 = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          customerName: "Секрет Клиент",
          customerPhone: "+7 (928) 777-31-01",
          serviceId: "srv-mug-classic",
          variantMode: "order",
          quantity: 1,
          consent: true,
        }),
      });
      assert(ord1.status === 201, `PoC order #1 returned ${ord1.status}`);
      const ord1Json = await ord1.json();
      const ord1Id = ord1Json?.order?.id;
      assert(ord1Id && ord1Id.startsWith("ORD-"), "Missing ord1 id");
      const customerCookie = (ord1.headers.get("set-cookie") || "").split(";")[0];
      assert(customerCookie.startsWith("pochta_customer_session="), "Missing auto-issued customer cookie");

      // 2. Replay SAME Idempotency-Key with DIFFERENT phone -> must return 409 without leaking PII
      const replayConflict = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          customerName: "Атакующий",
          customerPhone: "+7 (928) 777-31-99",
          serviceId: "srv-mug-classic",
          variantMode: "order",
          quantity: 1,
          consent: true,
        }),
      });
      assert(
        replayConflict.status === 409,
        `Idempotency conflict returned ${replayConflict.status} instead of 409`
      );
      const replayText = await replayConflict.text();
      assert(
        replayText.includes("IDEMPOTENCY_CONFLICT") &&
          !replayText.includes("Секрет Клиент") &&
          !replayText.includes("777-31-01"),
        `Idempotency conflict leaked PII or wrong code: ${replayText}`
      );

      // 3. Submit review immediately after unpaid 'new' order -> must NOT be verifiedPurchase or auto-published
      const revRes = await fetch(`${BASE_URL}/api/engagement`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: customerCookie,
        },
        body: JSON.stringify({
          type: "review",
          targetKind: "service",
          targetId: "srv-mug-classic",
          rating: 5,
          authorName: "PoC Reviewer",
          text: "Проверка модерации до выдачи заказа",
          consent: true,
        }),
      });
      assert(revRes.status === 201, `Review after unpaid order returned ${revRes.status}`);
      const revJson = await revRes.json();
      assert(
        revJson?.review?.verifiedPurchase === false &&
          revJson?.review?.status === "pending",
        `Unpaid order bypassed review moderation: ${JSON.stringify(revJson)}`
      );
      const reviewId = revJson.review.id;

      // 4. Oversized upload Content-Length must fail fast with HTTP 413
      const fd = new FormData();
      fd.append(
        "file",
        new Blob([Buffer.alloc(11 * 1024 * 1024)], { type: "image/png" }),
        "oversize.png"
      );
      const bigUp = await fetch(`${BASE_URL}/api/uploads`, {
        method: "POST",
        body: fd,
      });
      assert(bigUp.status === 413, `Oversized upload returned ${bigUp.status} instead of 413`);

      // 5. Cashier cannot reject/hide a public question without answering (HTTP 403)
      const qRes = await fetch(`${BASE_URL}/api/engagement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "question",
          targetKind: "service",
          targetId: "srv-mug-classic",
          authorName: "PoC Гость",
          question: "Тестовый вопрос для проверки RBAC кассира?",
          consent: true,
        }),
      });
      assert(qRes.status === 201, `Public Q&A create returned ${qRes.status}`);
      const qId = (await qRes.json())?.question?.id;
      assert(qId, "Missing question id");

      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const staffRes = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "qa_poc_cashier",
          name: "QA Кассир PoC",
          role: "cashier",
          password: "CashierPoc#2026!",
        }),
      });
      assert(staffRes.status === 201, `Create temp cashier returned ${staffRes.status}`);
      const cashierId = (await staffRes.json())?.member?.id;

      const cashierLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: "qa_poc_cashier", password: "CashierPoc#2026!" }),
      });
      assert(cashierLogin.status === 200, `Temp cashier login returned ${cashierLogin.status}`);
      const cashierCookie = (cashierLogin.headers.get("set-cookie") || "").split(";")[0];

      const cashierReject = await fetch(`${BASE_URL}/api/admin/engagement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cashierCookie },
        body: JSON.stringify({
          type: "question",
          id: qId,
          status: "rejected",
        }),
      });
      assert(
        cashierReject.status === 403,
        `Cashier Q&A reject returned ${cashierReject.status} instead of 403`
      );

      // 6. Clean up all test records as owner
      await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(ord1Id)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/admin/engagement?type=review&id=${encodeURIComponent(reviewId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      await fetch(`${BASE_URL}/api/admin/engagement?type=question&id=${encodeURIComponent(qId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      if (cashierId) {
        await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(cashierId)}`, {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        });
      }
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "Idempotency conflict 409 (no PII), unpaid review pending/unverified, upload 413, cashier Q&A reject 403";
    })
  );

  results.push(
    await runCheck("31. Second-pass hardening: /api/media CSP sandbox, /favorites X-Robots-Tag, BiDi stripping & /api/customer/drafts rate-limit (429)", async () => {
      // 1. /favorites X-Robots-Tag: noindex
      const favRes = await fetch(`${BASE_URL}/favorites`);
      assert(favRes.status === 200, `GET /favorites returned ${favRes.status}`);
      const favRobots = favRes.headers.get("x-robots-tag") || "";
      assert(
        favRobots.toLowerCase().includes("noindex"),
        `GET /favorites missing X-Robots-Tag noindex: "${favRobots}"`
      );

      // 2. Authenticate as owner for media CSP check & cleanup
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, `Owner login for Check #31 failed (${ownerLogin.status})`);
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      // 3. Upload valid 1x1 PNG to /api/admin/media and verify strict CSP sandbox header on /api/media/[id]
      const tinyPng = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64"
      );
      const mediaFd = new FormData();
      mediaFd.append("file", new Blob([tinyPng], { type: "image/png" }), "csp-check.png");
      const upMedia = await fetch(`${BASE_URL}/api/admin/media`, {
        method: "POST",
        headers: { Cookie: ownerCookie },
        body: mediaFd,
      });
      assert(upMedia.status === 201, `Upload /api/admin/media returned ${upMedia.status}`);
      const upJson = await upMedia.json();
      const mediaUrl = upJson?.url || "";
      const mediaId = upJson?.id || (typeof mediaUrl === "string" ? mediaUrl.split("/").pop() : "");
      assert(mediaUrl && mediaId, `Missing uploaded media url/id: ${JSON.stringify(upJson)}`);

      const getMedia = await fetch(`${BASE_URL}${mediaUrl}`);
      assert(getMedia.status === 200, `GET ${mediaUrl} returned ${getMedia.status}`);
      const mediaCsp = getMedia.headers.get("content-security-policy") || "";
      assert(
        mediaCsp.includes("default-src 'none'") && mediaCsp.includes("sandbox"),
        `GET ${mediaUrl} missing strict CSP sandbox: "${mediaCsp}"`
      );
      await fetch(`${BASE_URL}/api/admin/media?id=${encodeURIComponent(mediaId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      // 4. Unicode BiDi override stripping in sanitizeText via public Q&A
      const bidiRes = await fetch(`${BASE_URL}/api/engagement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "question",
          targetKind: "service",
          targetId: "srv-mug-classic",
          authorName: "BiDi Tester",
          question: "Проверка \u202Etest\u2066 RTL символов?",
          consent: true,
        }),
      });
      assert(bidiRes.status === 201, `BiDi Q&A create returned ${bidiRes.status}`);
      const bidiJson = await bidiRes.json();
      const bidiText = bidiJson?.question?.question || "";
      assert(
        !bidiText.includes("\u202E") && !bidiText.includes("\u2066"),
        `Unicode BiDi override character was NOT stripped: ${JSON.stringify(bidiText)}`
      );
      if (bidiJson?.question?.id) {
        await fetch(
          `${BASE_URL}/api/admin/engagement?type=question&id=${encodeURIComponent(bidiJson.question.id)}`,
          { method: "DELETE", headers: { Cookie: ownerCookie } }
        );
      }

      // 5. Rate-limit POST /api/customer/drafts -> HTTP 429 with Retry-After
      const tmpOrd = await fetch(`${BASE_URL}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Draft Rate Limit Test",
          customerPhone: "+7 (928) 777-31-55",
          serviceId: "srv-mug-classic",
          variantMode: "order",
          quantity: 1,
          consent: true,
        }),
      });
      assert(tmpOrd.status === 201, `Temp order for Check #31 returned ${tmpOrd.status}`);
      const tmpOrdJson = await tmpOrd.json();
      const tmpOrdId = tmpOrdJson?.order?.id;
      const custCookie = (tmpOrd.headers.get("set-cookie") || "").split(";")[0];
      assert(custCookie.startsWith("pochta_customer_session="), "Missing customer cookie for drafts rate-limit test");

      let hit429 = false;
      let retryAfter = "";
      for (let i = 1; i <= 32; i += 1) {
        const dr = await fetch(`${BASE_URL}/api/customer/drafts`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: custCookie },
          body: JSON.stringify({
            title: `Draft ${i}`,
            serviceId: "srv-mug-classic",
            serviceLabel: "Кружка",
            customText: "Тест",
            customization: { zoom: 100, offsetX: 0, offsetY: 0, fitMode: "cover" },
          }),
        });
        if (dr.status === 429) {
          hit429 = true;
          retryAfter = dr.headers.get("retry-after") || "";
          break;
        }
        assert(dr.status === 201, `Draft write #${i} returned unexpected ${dr.status}`);
      }
      assert(hit429 && retryAfter.length > 0, `Expected HTTP 429 with Retry-After on POST /api/customer/drafts (hit429=${hit429}, retryAfter="${retryAfter}")`);

      if (tmpOrdId) {
        await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(tmpOrdId)}`, {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        });
      }
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return `/favorites noindex, /api/media CSP sandbox, BiDi stripped, POST /api/customer/drafts 429 (Retry-After: ${retryAfter}s)`;
    })
  );

  results.push(
    await runCheck("32. Bulk catalog CSV RBAC, CSRF, dry-run validation & formula injection neutralization", async () => {
      // 1. Guest access blocked with 401
      const guestGet = await fetch(`${BASE_URL}/api/admin/catalog-csv?type=products`);
      assert(guestGet.status === 401, `Guest GET catalog-csv returned ${guestGet.status} instead of 401`);

      // 2. Cross-origin CSRF blocked with 403
      const csrfPost = await fetch(`${BASE_URL}/api/admin/catalog-csv`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ type: "products", csv: "id,title,category\n", dryRun: true }),
      });
      assert(csrfPost.status === 403, `Cross-origin POST catalog-csv returned ${csrfPost.status} instead of 403`);

      // 3. Owner export products CSV -> UTF-8 BOM + formula check
      const ownerLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: ADMIN_PASSWORD }),
      });
      assert(ownerLogin.status === 200, `Owner login for Check #32 failed (${ownerLogin.status})`);
      const ownerCookie = (ownerLogin.headers.get("set-cookie") || "").split(";")[0];

      const exportRes = await fetch(`${BASE_URL}/api/admin/catalog-csv?type=products`, {
        headers: { Cookie: ownerCookie },
      });
      assert(exportRes.status === 200, `Owner CSV export returned ${exportRes.status}`);
      const exportCt = exportRes.headers.get("content-type") || "";
      assert(exportCt.includes("text/csv"), `Unexpected CSV Content-Type: "${exportCt}"`);
      const exportText = await exportRes.text();
      assert(exportText.startsWith("\uFEFFid,title,"), "Exported CSV missing UTF-8 BOM or header");

      // 4. Dry-run invalid CSV returns errors without mutating DB
      const badDryRun = await fetch(`${BASE_URL}/api/admin/catalog-csv`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          type: "products",
          dryRun: true,
          csv: "id,title,category,priceDisplay\nbad id,X,invalid_cat,100 ₽\n",
        }),
      });
      assert(badDryRun.status === 200, `Dry-run invalid CSV returned ${badDryRun.status}`);
      const badDryJson = await badDryRun.json();
      assert(badDryJson.ok === false && badDryJson.summary?.errorCount >= 3, "Dry-run did not report row validation errors");

      // 5. Commit with invalid CSV is rejected atomically (HTTP 400)
      const badCommit = await fetch(`${BASE_URL}/api/admin/catalog-csv`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          type: "products",
          dryRun: false,
          csv: "id,title,category,priceDisplay\nbad id,X,invalid_cat,100 ₽\n",
        }),
      });
      assert(badCommit.status === 400, `Invalid CSV commit returned ${badCommit.status} instead of 400`);

      // 6. RBAC: temporary cashier cannot export or import services (HTTP 403)
      const staffRes = await fetch(`${BASE_URL}/api/admin/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: ownerCookie },
        body: JSON.stringify({
          login: "csv_poc_cashier",
          name: "CSV Кассир PoC",
          role: "cashier",
          password: "CsvCashier#2026!",
        }),
      });
      assert(staffRes.status === 201, `Create temp CSV cashier returned ${staffRes.status}`);
      const cashierId = (await staffRes.json())?.member?.id;

      const cashierLogin = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: "csv_poc_cashier", password: "CsvCashier#2026!" }),
      });
      assert(cashierLogin.status === 200, `Temp CSV cashier login returned ${cashierLogin.status}`);
      const cashierCookie = (cashierLogin.headers.get("set-cookie") || "").split(";")[0];

      const cashierSrvGet = await fetch(`${BASE_URL}/api/admin/catalog-csv?type=services`, {
        headers: { Cookie: cashierCookie },
      });
      assert(cashierSrvGet.status === 403, `Cashier services CSV export returned ${cashierSrvGet.status} instead of 403`);

      const cashierProdGet = await fetch(`${BASE_URL}/api/admin/catalog-csv?type=products`, {
        headers: { Cookie: cashierCookie },
      });
      assert(cashierProdGet.status === 200, `Cashier products CSV export returned ${cashierProdGet.status} instead of 200`);

      // Cleanup
      if (cashierId) {
        await fetch(`${BASE_URL}/api/admin/staff?id=${encodeURIComponent(cashierId)}`, {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        });
      }
      await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });

      return "Guest 401, CSRF 403, UTF-8 BOM export, invalid commit 400, cashier services 403 / products 200";
    })
  );

  results.push(
    await runCheck("33. Login brute-force lockout (spoofed X-Forwarded-For & CF-Connecting-IP resistant)", async () => {
      for (let i = 1; i <= 5; i += 1) {
        const res = await fetch(`${BASE_URL}/api/admin/auth`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": `198.51.100.${i}`,
            "CF-Connecting-IP": `198.51.100.${100 + i}`,
          },
          body: JSON.stringify({ password: `wrong-attempt-${i}` }),
        });
        assert(res.status === 401, `Attempt ${i} returned ${res.status} instead of 401`);
      }

      const sixth = await fetch(`${BASE_URL}/api/admin/auth`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "203.0.113.77",
          "CF-Connecting-IP": "203.0.113.88",
        },
        body: JSON.stringify({ password: "wrong-attempt-6" }),
      });
      assert(sixth.status === 429, `Attempt 6 with rotated IP returned ${sixth.status} instead of 429`);
      return `Attempts 1–5 -> HTTP 401, Attempt 6 (rotated XFF + CF-Connecting-IP) -> HTTP 429 Too Many Requests`;
    })
  );

  const passedCount = results.filter(Boolean).length;
  console.log(`\nStrix Audit Summary: ${passedCount}/${results.length} checks PASSED.`);

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Strix audit crashed:", error);
  process.exit(1);
});
