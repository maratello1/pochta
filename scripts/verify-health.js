/**
 * Health check script verifying HTML routes (/, /admin, /privacy, /consent, /offer),
 * /api/cms integrity, and compiled Next.js stylesheet delivery (HTTP 200 OK).
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

async function fetchWithCheck(url) {
  const response = await fetch(url);
  const body = await response.text();
  return {
    url,
    status: response.status,
    contentType: response.headers.get("content-type") || "",
    body,
    bytes: Buffer.byteLength(body, "utf8"),
  };
}

async function main() {
  const failures = [];

  console.log(`Checking Pochta Radosti storefront health at ${BASE_URL}...`);

  const home = await fetchWithCheck(`${BASE_URL}/`);
  if (home.status !== 200) {
    failures.push(`GET / returned HTTP ${home.status}`);
  } else {
    console.log(`OK  GET / -> HTTP 200 (${home.bytes} bytes)`);
  }

  const admin = await fetchWithCheck(`${BASE_URL}/admin`);
  if (admin.status !== 200) {
    failures.push(`GET /admin returned HTTP ${admin.status}`);
  } else {
    console.log(`OK  GET /admin -> HTTP 200 (${admin.bytes} bytes)`);
  }

  for (const route of [
    "/catalog",
    "/catalog/anime_kpop",
    "/product/prod-skullpanda",
    "/services",
    "/services/srv-mug-classic",
    "/portfolio",
    "/delivery",
    "/express",
    "/box-builder",
    "/gift-certificate",
    "/favorites",
    "/corporate",
    "/orders",
    "/cart",
    "/checkout",
    "/privacy",
    "/consent",
    "/offer",
    "/sitemap.xml",
    "/robots.txt",
    "/llms.txt",
  ]) {
    const page = await fetchWithCheck(`${BASE_URL}${route}`);
    if (page.status !== 200) {
      failures.push(`GET ${route} returned HTTP ${page.status}`);
    } else {
      console.log(`OK  GET ${route} -> HTTP 200 (${page.bytes} bytes)`);
    }
  }

  const api = await fetchWithCheck(`${BASE_URL}/api/cms`);
  if (api.status !== 200) {
    failures.push(`GET /api/cms returned HTTP ${api.status}`);
  } else {
    const parsed = JSON.parse(api.body);
    const serviceCount = Array.isArray(parsed.services)
      ? parsed.services.length
      : 0;
    const portfolioCount = Array.isArray(parsed.portfolio)
      ? parsed.portfolio.length
      : 0;
    const productCount = Array.isArray(parsed.products)
      ? parsed.products.length
      : 0;

    console.log(
      `OK  GET /api/cms -> HTTP 200 (services=${serviceCount}, portfolio=${portfolioCount}, products=${productCount})`
    );

    if (serviceCount < 16) {
      failures.push(`Expected at least 16 services in /api/cms, got ${serviceCount}`);
    }
  }

  const healthRes = await fetchWithCheck(`${BASE_URL}/api/health`);
  if (healthRes.status !== 200) {
    failures.push(`GET /api/health failed: HTTP ${healthRes.status}`);
  } else {
    let healthJson = {};
    try {
      healthJson = JSON.parse(healthRes.body);
    } catch {
      failures.push("GET /api/health returned invalid JSON");
    }
    if (healthJson.ok !== true || healthJson.db !== "ok" || healthJson.schemaVersion !== "4") {
      failures.push(
        `GET /api/health unexpected payload: ok=${healthJson.ok}, db=${healthJson.db}, schemaVersion=${healthJson.schemaVersion}`
      );
    } else {
      console.log(
        `OK  GET /api/health -> HTTP 200 (schema=v${healthJson.schemaVersion}, db=${healthJson.db})`
      );
    }
  }

  const searchRes = await fetchWithCheck(`${BASE_URL}/api/search?q=rhe%3Brf`);
  if (searchRes.status !== 200) {
    failures.push(`GET /api/search?q=rhe;rf failed: HTTP ${searchRes.status}`);
  } else {
    let searchJson = {};
    try {
      searchJson = JSON.parse(searchRes.body);
    } catch {
      failures.push("GET /api/search returned invalid JSON");
    }
    const itemsLen = Number(searchJson.totalMatches ?? 0);
    if (
      searchJson.ok !== true ||
      itemsLen < 1 ||
      searchJson.matchReason !== "layout" ||
      searchJson.correctedQuery !== "кружка"
    ) {
      failures.push(
        `GET /api/search?q=rhe;rf unexpected response: totalMatches=${itemsLen}, matchReason=${searchJson.matchReason}, correctedQuery=${searchJson.correctedQuery}`
      );
    } else {
      console.log(
        `OK  GET /api/search?q=rhe;rf -> HTTP 200 (${itemsLen} matches, corrected="${searchJson.correctedQuery}")`
      );
    }
  }

  const cssMatches = Array.from(
    home.body.matchAll(/href="([^"]*\/_next\/static\/[^"]+\.css[^"]*)"/g)
  ).map((match) => match[1]);

  if (cssMatches.length === 0) {
    failures.push("No /_next/static/...css stylesheet links found in HTML of /");
  } else {
    for (const rawHref of cssMatches) {
      const cssUrl = rawHref.startsWith("http")
        ? rawHref
        : `${BASE_URL}${rawHref}`;
      const cssRes = await fetchWithCheck(cssUrl);
      if (cssRes.status !== 200 || cssRes.bytes < 4096) {
        failures.push(
          `CSS ${cssUrl} failed: status=${cssRes.status}, bytes=${cssRes.bytes}`
        );
      } else {
        console.log(
          `OK  GET ${rawHref} -> HTTP 200 (${cssRes.bytes} bytes)`
        );
      }
    }
  }

  if (failures.length > 0) {
    console.error("\nHealth check FAILED:");
    for (const msg of failures) {
      console.error(` - ${msg}`);
    }
    process.exit(1);
  }

  console.log("\nAll Pochta Radosti health checks PASSED.");
}

main().catch((error) => {
  console.error("Health check crashed:", error);
  process.exit(1);
});
