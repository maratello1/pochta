/**
 * End-to-end persistence & functional verification suite across a COLD SERVER RESTART.
 *
 * Spawns an isolated Next.js production server backed by a temporary SQLite WAL database
 * and storage folder, mutates every storefront entity (settings, layout structure, Hero,
 * reviews, socials, services, products, portfolio, promo codes, 300 DPI upload, cart order,
 * customer cabinet PIN/drafts, atomic order PATCH status+comment, and RBAC staff account),
 * then KILLS the server process, COLD-RESTARTS a new Next.js process against the exact
 * same SQLite WAL database, and proves every single change survived on both API and SSR HTML.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const PORT = Number.parseInt(process.env.E2E_PORT || "3011", 10);
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractCookie(setCookieHeaders, cookieName) {
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${cookieName}=`)) {
      return header.split(";")[0];
    }
  }
  return "";
}

function getSetCookies(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

async function waitForServerReady(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/cms`);
      if (res.ok) return;
    } catch {
      // Wait for socket bind
    }
    await sleep(300);
  }
  throw new Error(`Timed out waiting for ${BASE_URL} to start`);
}

function startNextServer(sqlitePath, storageDir) {
  const nextBin = path.join(
    process.cwd(),
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );
  const stderrChunks = [];
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      STORE_SQLITE_PATH: sqlitePath,
      STORE_STORAGE_DIR: storageDir,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stderr.on("data", (chunk) => {
    stderrChunks.push(chunk.toString("utf8"));
  });

  return { child, stderrChunks };
}

async function stopNextServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore
      }
      resolve();
    }, 5000);

    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });

    try {
      child.kill("SIGTERM");
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function apiJson(urlPath, options = {}) {
  const res = await fetch(`${BASE_URL}${urlPath}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response
  }
  return {
    status: res.status,
    headers: res.headers,
    setCookies: getSetCookies(res.headers),
    json,
    text,
  };
}

function buildMinimalValidPng() {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ScAAAAASUVORK5CYII=",
    "base64"
  );
}

async function runPhase(label, fn) {
  const result = await fn();
  console.log(`PASS [${label}]`);
  return result;
}

async function main() {
  const adminPassword = readEnvLocalAdminPassword();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pochta-e2e-"));
  const sqlitePath = path.join(tempRoot, "pochta.sqlite");
  const storageDir = path.join(tempRoot, "storage");

  let activeChild = null;
  let ownerCookie = "";
  let customerCookie = "";
  let uploadedFileId = "";
  let createdOrderId = "";
  let createdDraftId = "";
  let createdStaffId = "";

  console.log(`Running Full E2E Persistence Test (SQLite: ${sqlitePath})...`);

  try {
    const boot1 = startNextServer(sqlitePath, storageDir);
    activeChild = boot1.child;
    await waitForServerReady();
    console.log(`Server #1 booted on ${BASE_URL} (PID ${activeChild.pid})`);

    await runPhase("1. Owner authentication via POST /api/admin/auth", async () => {
      const auth = await apiJson("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });
      assert(auth.status === 200 && auth.json?.ok, `Login failed: ${auth.status}`);
      ownerCookie = extractCookie(auth.setCookies, "pochta_admin_session");
      assert(ownerCookie.length > 20, "Missing pochta_admin_session cookie");
    });

    const initialCmsRes = await apiJson("/api/cms", {
      headers: { Cookie: ownerCookie },
    });
    assert(initialCmsRes.status === 200, "Failed initial GET /api/cms");
    const baseDb = initialCmsRes.json;

    const customBannerText = "E2E ТЕСТ-БАННЕР: СКИДКА ПОСТОЯННАЯ";
    const customHours = "09:30 – 22:15 (E2E тест)";
    const customLandmark = "E2E Ориентир: Кирова 1Д";
    const customHeroMain = "E2E Главный Заголовок Студии";
    const customHeroAccent = "в Нальчике 24/7!";
    const customReviewAuthor = "Елена Тест-Проверкина";
    const customServiceId = `srv-custom-e2e-${Date.now()}`;
    const customProductId = `prod-e2e-${Date.now()}`;
    const customPortfolioId = `port-e2e-${Date.now()}`;
    const customPromoCode = "PERSIST15";

    await runPhase("2. Update Settings without overwriting layout (shopName, hours, phoneRaw, landmark, banner)", async () => {
      const res = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          settings: {
            promoBannerText: customBannerText,
            hours: customHours,
            landmark: customLandmark,
            phoneDisplay: "+7 (928) 123-45-67",
            phoneRaw: "79281234567",
          },
        }),
      });
      assert(res.status === 200 && res.json?.ok, `Settings save failed: ${res.status}`);
      assert(
        res.json.data.settings.hours === customHours &&
          res.json.data.settings.phoneRaw === "79281234567",
        "Settings response did not reflect patch"
      );
    });

    await runPhase("3. Update Structure layout only (move catalog first, hide gift_finder, custom Hero H1)", async () => {
      const baseLayout = baseDb.settings.layout;
      const reorderedSections = [
        baseLayout.sections.find((s) => s.id === "catalog"),
        ...baseLayout.sections.filter((s) => s.id !== "catalog"),
      ].map((s) =>
        s.id === "gift_finder" ? { ...s, visible: false } : s
      );

      const res = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          settings: {
            layout: {
              ...baseLayout,
              hero: {
                ...baseLayout.hero,
                titleMain: customHeroMain,
                titleAccent: customHeroAccent,
              },
              sections: reorderedSections,
            },
          },
        }),
      });
      assert(res.status === 200 && res.json?.ok, `Structure save failed: ${res.status}`);
      assert(
        res.json.data.settings.hours === customHours,
        "Structure patch accidentally erased previous Settings change!"
      );
    });

    await runPhase("4. Update Reviews & Socials collections via PUT /api/cms", async () => {
      const nextReviews = [
        {
          id: "rev-e2e-1",
          author: customReviewAuthor,
          badge: "Постоянный клиент",
          date: "22 нояб. 2026",
          rating: 5,
          source: "Яндекс Карты",
          text: "Отличная проверка сохранения отзывов в SQLite!",
          serviceTag: "Кружка с фото",
        },
        ...baseDb.reviews,
      ];
      const nextSocials = baseDb.socials.map((soc, idx) =>
        idx === 0 ? { ...soc, subscribers: "99 999 E2E" } : soc
      );

      const revRes = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ reviews: nextReviews, socials: nextSocials }),
      });
      assert(revRes.status === 200 && revRes.json?.ok, `Reviews/Socials save failed: ${revRes.status}`);
      assert(
        revRes.json.data.reviews[0]?.author === customReviewAuthor,
        "Added review missing in PUT response"
      );
      assert(
        revRes.json.data.socials[0]?.subscribers === "99 999 E2E",
        "Updated social subscribers missing in PUT response"
      );
    });

    await runPhase("5. Reorder + Add/Edit Services, Products, Portfolio & Promos", async () => {
      const nextServices = [
        {
          id: customServiceId,
          title: "E2E Тестовая услуга кружки",
          shortLabel: "E2E Услуга",
          category: "mugs",
          priceOrder: 777,
          priceStock: 555,
          priceDisplay: "555 ₽ из наличия · 777 ₽ на заказ",
          turnaround: "20 минут",
          description: "Создано в автотесте персистентности.",
          specs: [{ label: "Тест", value: "OK" }],
          badge: "E2E",
          featured: true,
          active: true,
          wholesaleEligible: true,
          mockupType: "mug",
          imageUrl: baseDb.services[0].imageUrl,
        },
        baseDb.services[1],
        baseDb.services[0],
        ...baseDb.services.slice(2),
      ];

      const nextProducts = [
        {
          id: customProductId,
          title: "E2E Тестовый подарок капибара",
          shortLabel: "E2E Подарок",
          category: "anime_kpop",
          priceDisplay: "650 ₽",
          inStock: false,
          description: "Товар автотеста для проверки базы данных.",
          badge: "E2E",
          imageUrl: baseDb.products[0].imageUrl,
        },
        baseDb.products[1],
        baseDb.products[0],
        ...baseDb.products.slice(2),
      ];

      const nextPortfolio = [
        {
          id: customPortfolioId,
          title: "E2E Работа студии",
          shortLabel: "E2E Работа",
          category: "mugs",
          description: "Автотест портфолио.",
          priceTag: "777 ₽",
          turnaroundTag: "15 минут",
          imageUrl: baseDb.portfolio[0].imageUrl,
          sourcePlatform: "Telegram",
          sourceUrl: "https://t.me/pochtaradosti",
          featured: true,
        },
        ...baseDb.portfolio,
      ];

      const nextPromos = [
        {
          id: "promo-e2e",
          code: customPromoCode,
          label: "E2E скидка 15%",
          discountType: "percent",
          value: 15,
          minOrderTotal: 300,
          active: true,
        },
        ...(baseDb.promos ?? []),
      ];

      const res = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          services: nextServices,
          products: nextProducts,
          portfolio: nextPortfolio,
          promos: nextPromos,
        }),
      });
      assert(res.status === 200 && res.json?.ok, `Catalog PUT failed: ${res.status}`);

      const validateRes = await apiJson("/api/promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: customPromoCode, subtotal: 1000 }),
      });
      assert(
        validateRes.status === 200 &&
          validateRes.json?.valid === true &&
          validateRes.json?.discountAmount === 150,
        `Promo validation mismatch: ${validateRes.text}`
      );
    });

    await runPhase("6. Upload 300 DPI PNG -> Place Order with Promo -> Update Status & Comment -> Save Cloud Draft", async () => {
      const formData = new FormData();
      const pngBytes = buildMinimalValidPng();
      formData.append(
        "file",
        new File([pngBytes], "e2e-photo.png", { type: "image/png" })
      );

      const uploadRes = await apiJson("/api/uploads", {
        method: "POST",
        body: formData,
      });
      assert(uploadRes.status === 201 && uploadRes.json?.fileId, `Upload failed: ${uploadRes.text}`);
      uploadedFileId = uploadRes.json.fileId;

      const orderRes = await apiJson("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Тимур Проверка",
          customerPhone: "+7 (928) 555-77-99",
          deliveryMethod: "Самовывоз: ТРК «Галерея», -1 этаж",
          promoCode: customPromoCode,
          consent: true,
          items: [
            {
              kind: "service",
              itemId: customServiceId,
              variantMode: "order",
              quantity: 2,
              customText: "С днём рождения E2E!",
              originalPhotoId: uploadedFileId,
            },
          ],
        }),
      });
      assert(orderRes.status === 201 && orderRes.json?.order?.id, `Order create failed: ${orderRes.text}`);
      createdOrderId = orderRes.json.order.id;
      assert(
        orderRes.json.order.promoCode === customPromoCode &&
          orderRes.json.order.estimatedTotal < 1554,
        `Promo discount was not applied on order create: ${orderRes.text}`
      );
      customerCookie = extractCookie(orderRes.setCookies, "pochta_customer_session");
      assert(customerCookie.length > 20, "Order creation did not auto-issue customer session cookie");

      const patchRes = await apiJson(`/api/orders/${encodeURIComponent(createdOrderId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          status: "printing",
          comment: "E2E заметка мастера: готовить подарочный пакет",
        }),
      });
      assert(
        patchRes.status === 200 &&
          patchRes.json?.order?.status === "printing" &&
          patchRes.json?.order?.comment === "E2E заметка мастера: готовить подарочный пакет",
        `Order PATCH failed: ${patchRes.text}`
      );

      const draftRes = await apiJson("/api/customer/drafts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: customerCookie,
        },
        body: JSON.stringify({
          title: "E2E Облачный макет",
          serviceId: customServiceId,
          serviceLabel: "E2E Услуга",
          customText: "Макет для рестарта",
          customization: {
            zoom: 120,
            surfaceColor: "cream",
            textileSize: "L",
            designerAssist: "fit-text",
            originalPhotoId: uploadedFileId,
          },
        }),
      });
      assert(draftRes.status === 201 && draftRes.json?.draft?.id, `Cloud draft failed: ${draftRes.text}`);
      createdDraftId = draftRes.json.draft.id;
    });

    await runPhase("7. Verify Online SQLite Backup & RBAC Staff Creation", async () => {
      const backupRes = await fetch(`${BASE_URL}/api/admin/backup?format=sqlite`, {
        headers: { Cookie: ownerCookie },
      });
      assert(backupRes.status === 200, `SQLite backup failed: ${backupRes.status}`);
      const buf = Buffer.from(await backupRes.arrayBuffer());
      assert(
        buf.subarray(0, 15).toString("utf8") === "SQLite format 3",
        "SQLite backup magic bytes mismatch"
      );

      const staffRes = await apiJson("/api/admin/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          login: "e2e_master",
          name: "Мастер E2E",
          role: "master",
          password: "masterPass987",
        }),
      });
      assert(staffRes.status === 201 && staffRes.json?.member?.id, `Staff create failed: ${staffRes.text}`);
      createdStaffId = staffRes.json.member.id;
    });

    console.log("Stopping Server #1 for COLD RESTART persistence test...");
    await stopNextServer(activeChild);
    activeChild = null;
    await sleep(1200);

    const boot2 = startNextServer(sqlitePath, storageDir);
    activeChild = boot2.child;
    await waitForServerReady();
    console.log(`Server #2 (COLD RESTART) booted on ${BASE_URL} (PID ${activeChild.pid})`);

    await runPhase("8. Verify Settings, Structure, Hero H1, Hidden Section, Reviews & Socials survived restart on / SSR HTML", async () => {
      const homeRes = await fetch(`${BASE_URL}/`);
      const html = await homeRes.text();
      assert(homeRes.status === 200, `GET / after restart returned ${homeRes.status}`);
      assert(html.includes(customBannerText), "Promo banner missing on / after restart");
      assert(html.includes(customHours), "Hours missing on / after restart");
      assert(html.includes("tel:+79281234567"), "Updated tel:+phoneRaw missing on / after restart");
      assert(html.includes(customHeroMain), "Custom Hero H1 missing on / after restart");
      assert(html.includes(customHeroAccent), "Custom Hero accent missing on / after restart");
      assert(!html.includes('id="gift-finder"'), "Hidden gift-finder section still rendered after restart");
      assert(html.includes(customReviewAuthor), "Added customer review missing on / after restart");
      assert(html.includes("99 999 E2E"), "Updated social subscribers missing on / after restart");
      const idxCatalog = html.indexOf('id="catalog"');
      const idxServices = html.indexOf('id="services"');
      assert(
        idxCatalog > 0 && idxServices > 0 && idxCatalog < idxServices,
        "Custom section order (#catalog before #services) did not persist after restart"
      );
    });

    await runPhase("9. Verify Catalog Reordering, Added Items & Promos survived restart on /services, /catalog, /portfolio", async () => {
      const srvHtml = await (await fetch(`${BASE_URL}/services`)).text();
      assert(srvHtml.includes("E2E Тестовая услуга кружки"), "Added service missing on /services after restart");
      const prodHtml = await (await fetch(`${BASE_URL}/catalog`)).text();
      assert(prodHtml.includes("E2E Тестовый подарок капибара"), "Added product missing on /catalog after restart");
      const portHtml = await (await fetch(`${BASE_URL}/portfolio`)).text();
      assert(portHtml.includes("E2E Работа студии"), "Added portfolio item missing on /portfolio after restart");

      const promoRes = await apiJson("/api/promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: customPromoCode, subtotal: 1000 }),
      });
      assert(
        promoRes.status === 200 && promoRes.json?.valid === true,
        "Custom promo lost after restart"
      );
    });

    await runPhase("10. Verify Order Status Tracker, 300 DPI Upload, Customer Cabinet & Cloud Draft survived restart", async () => {
      const statusRes = await apiJson("/api/orders/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: createdOrderId, phoneLast4: "7799" }),
      });
      assert(
        statusRes.status === 200 && statusRes.json?.order?.status === "printing",
        `Order tracker after restart failed: ${statusRes.text}`
      );

      const auth2 = await apiJson("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });
      ownerCookie = extractCookie(auth2.setCookies, "pochta_admin_session");
      assert(ownerCookie.length > 20, "Owner re-auth after restart failed");

      const cms2 = await apiJson("/api/cms", {
        headers: { Cookie: ownerCookie },
      });
      const persistedOrder = cms2.json?.orders?.find((o) => o.id === createdOrderId);
      assert(
        persistedOrder &&
          persistedOrder.comment === "E2E заметка мастера: готовить подарочный пакет",
        "Persisted order comment lost after restart"
      );
      assert(
        cms2.json?.services?.[0]?.id === customServiceId &&
          cms2.json?.services?.[1]?.id === baseDb.services[1].id,
        "Service custom sort order lost after restart"
      );
      assert(
        cms2.json?.products?.[0]?.id === customProductId &&
          cms2.json?.products?.[1]?.id === baseDb.products[1].id,
        "Product custom sort order lost after restart"
      );

      const dlRes = await fetch(
        `${BASE_URL}/api/admin/uploads/${encodeURIComponent(uploadedFileId)}`,
        { headers: { Cookie: ownerCookie } }
      );
      assert(dlRes.status === 200, `300 DPI file download failed after restart: ${dlRes.status}`);
      const dlBuf = Buffer.from(await dlRes.arrayBuffer());
      assert(
        dlBuf.equals(buildMinimalValidPng()),
        "Downloaded 300 DPI PNG bytes differed after restart"
      );

      const custAuth = await apiJson("/api/customer/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: "+7 (928) 555-77-99",
          orderId: createdOrderId,
        }),
      });
      assert(
        custAuth.status === 200 &&
          custAuth.json?.drafts?.some((d) => d.id === createdDraftId),
        `Customer cloud draft missing after restart: ${custAuth.text}`
      );
      customerCookie = extractCookie(custAuth.setCookies, "pochta_customer_session");
    });

    await runPhase("11. Verify Staff Master account & RBAC enforcement survived restart", async () => {
      const masterAuth = await apiJson("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: "e2e_master", password: "masterPass987" }),
      });
      assert(masterAuth.status === 200 && masterAuth.json?.actor?.role === "master", `Master login failed after restart: ${masterAuth.text}`);
      const masterCookie = extractCookie(masterAuth.setCookies, "pochta_admin_session");

      const forbiddenSettings = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: masterCookie,
        },
        body: JSON.stringify({ settings: { hours: "HACK" } }),
      });
      assert(forbiddenSettings.status === 403, `Master should get 403 on settings PUT, got ${forbiddenSettings.status}`);

      const forbiddenDelete = await apiJson(`/api/orders/${encodeURIComponent(createdOrderId)}`, {
        method: "DELETE",
        headers: { Cookie: masterCookie },
      });
      assert(forbiddenDelete.status === 403, `Master should get 403 on order DELETE, got ${forbiddenDelete.status}`);

      const allowedCommentPatch = await apiJson(`/api/orders/${encodeURIComponent(createdOrderId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: masterCookie,
        },
        body: JSON.stringify({ comment: "Заметка обновлена мастером после рестарта" }),
      });
      assert(allowedCommentPatch.status === 200, `Master order comment PATCH failed: ${allowedCommentPatch.status}`);
    });

    await runPhase("12. Clean up Draft, Order, Staff & Reset CMS to Seed Defaults", async () => {
      const delDraft = await apiJson(
        `/api/customer/drafts?id=${encodeURIComponent(createdDraftId)}`,
        {
          method: "DELETE",
          headers: { Cookie: customerCookie },
        }
      );
      assert(delDraft.status === 200, `Delete draft failed: ${delDraft.text}`);

      const delOrder = await apiJson(`/api/orders/${encodeURIComponent(createdOrderId)}`, {
        method: "DELETE",
        headers: { Cookie: ownerCookie },
      });
      assert(delOrder.status === 200, `Delete order failed: ${delOrder.text}`);

      const delStaff = await apiJson(
        `/api/admin/staff?id=${encodeURIComponent(createdStaffId)}`,
        {
          method: "DELETE",
          headers: { Cookie: ownerCookie },
        }
      );
      assert(delStaff.status === 200, `Delete staff failed: ${delStaff.text}`);

      const resetRes = await apiJson("/api/cms", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Cookie: ownerCookie,
        },
        body: JSON.stringify({ action: "reset" }),
      });
      assert(
        resetRes.status === 200 &&
          resetRes.json?.data?.settings?.shopName === baseDb.settings.shopName,
        `Reset CMS failed: ${resetRes.text}`
      );
    });

    console.log("\nALL 12 COLD-RESTART E2E PERSISTENCE PHASES PASSED!");
  } finally {
    if (activeChild) {
      await stopNextServer(activeChild);
    }
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp handle cleanup race
    }
  }
}

main().catch((error) => {
  console.error("\nE2E Persistence Test FAILED:", error);
  process.exit(1);
});
