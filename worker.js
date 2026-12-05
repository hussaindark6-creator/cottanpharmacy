/**
 * ============================================================================
 * SaaS Multi-Tenant Cloudflare Worker API — worker.js
 * Version: 7.9.0 (v7.8.0 + حزمة التقوية: كاش ثيم لكل صيدلية، تجديد ليلي بالكرون فقط، REQUIRE_SECURITY، /api/manifest، فحص صحة عميق، منع معرّف منتج ".." ) | Previous 7.8.0 (v7.7.0 + قراءة بيانات المنتج من صورته /api/admin/ai/product-from-image — تحتاج ANTHROPIC_API_KEY)
 * Previous 7.7.0: نظام التصميم الموسّع: homeBlocks / copy في /api/admin/look/save
 * Previous 7.6.0: نظام خيارات التصميم Look: /api/admin/look/save بقيم مسموحة فقط
 * Previous 7.5.0: وضع STRICT_TENANTS + بنك المنتجات للسوبر أدمن فقط
 * Previous 7.4.x: ربط الدومينات الفرعية تلقائياً (Pages + DNS + Firebase) + كاش سلبي للصيدليات غير الموجودة
 * Previous 7.3.0 and older: تأمين، Turnstile، مناطق التوصيل، تنبيهات المخزون، نسخ احتياطي، كاش يومي عند منتصف الليل...
 * ============================================================================
 */

// ================= الإعدادات العامة ومشروع Firebase =================
const FIREBASE_PROJECT_ID = "cottanpharmacy";
const FIREBASE_API_KEY = "AIzaSyDXAp6CTcq3OlN2egGOj5Yg8jK5wUsR6Uc";
const DEFAULT_TENANT_ID = "cottanpharmacy";
const SUPER_ADMIN_EMAIL = "hussaindark6@gmail.com";

// ================= 0. دوال التشفير وتوليد التوكنات =================
function pemToArrayBuffer(pem) {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function base64url(input) {
  let str;
  if (typeof input === "string") {
    str = btoa(unescape(encodeURIComponent(input)));
  } else {
    str = btoa(String.fromCharCode(...new Uint8Array(input)));
  }
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signJWT(claims, privateKeyPem) {
  const header = { alg: "RS256", typ: "JWT" };
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64url(signature)}`;
}

async function createFirebaseCustomToken(uid, env, extraClaims = {}) {
  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid,
    claims: extraClaims
  };
  return signJWT(claims, serviceAccount.private_key);
}

let cachedAdminAccessToken = null;
let cachedAdminTokenExpiry = 0;

async function getAdminAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAdminAccessToken && cachedAdminTokenExpiry > now + 60) {
    return cachedAdminAccessToken;
  }
  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const claims = {
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  };
  const jwt = await signJWT(claims, serviceAccount.private_key);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
  });
  const data = await res.json();
  if (!data.access_token) throw new Error("تعذر الحصول على توكن صلاحيات Firebase Admin: " + JSON.stringify(data));

  cachedAdminAccessToken = data.access_token;
  cachedAdminTokenExpiry = now + (data.expires_in || 3600);
  return cachedAdminAccessToken;
}

async function firestoreAdminRequest(method, docPath, env, bodyFields = null) {
  const accessToken = await getAdminAccessToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${docPath}`;
  const options = {
    method,
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    }
  };
  if (bodyFields) options.body = JSON.stringify({ fields: bodyFields });
  const res = await fetch(url, options);
  if (res.status === 404) return null;
  return await res.json();
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    if (typeof v === "string") fields[k] = { stringValue: v };
    else if (typeof v === "number") fields[k] = { doubleValue: v };
    else if (typeof v === "boolean") fields[k] = { booleanValue: v };
    else if (v instanceof Date) fields[k] = { timestampValue: v.toISOString() };
    else if (Array.isArray(v)) {
      fields[k] = {
        arrayValue: {
          values: v.map(item => typeof item === "object" ? { mapValue: { fields: toFirestoreFields(item) } } : { stringValue: String(item) })
        }
      };
    } else if (typeof v === "object") {
      fields[k] = { mapValue: { fields: toFirestoreFields(v) } };
    }
  }
  return fields;
}

async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hashBuffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function generateSalt() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
}

function sanitizePhoneKey(phone) {
  return String(phone).replace(/[^0-9]/g, "");
}

// ================= 1. نظام CORS الديناميكي =================
function getCorsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  let allowOrigin = "*";
  if (origin) {
    if (
      origin.includes(".pages.dev") ||
      origin.includes("localhost") ||
      origin.includes("127.0.0.1") ||
      origin.match(/^https?:\/\/([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?$/)
    ) {
      allowOrigin = origin;
    }
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, Accept, X-Pharmacy-Id, If-None-Match",
    "Access-Control-Expose-Headers": "ETag, X-Cache-Status",
    "Access-Control-Allow-Credentials": "false",
    "Access-Control-Max-Age": "86400"
  };
}

function jsonResponse(data, status = 200, request = null, customHeaders = {}) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    ...(request ? getCorsHeaders(request) : { "Access-Control-Allow-Origin": "*" }),
    ...customHeaders
  };
  return new Response(JSON.stringify(data), { status, headers });
}

// ================= 2. استخراج معرّف الصيدلية =================
// strict=true (متغير STRICT_TENANTS=1): لا رجوع لصيدلية القطن عند غياب أي إشارة للصيدلية؛ تُعاد "" فيرفضها المعالج.
function extractTenantId(request, strict = false) {
  const headerTenant = request.headers.get("X-Pharmacy-Id");
  if (headerTenant && headerTenant.trim()) return headerTenant.trim().toLowerCase();

  const host = request.headers.get("X-Forwarded-Host") || request.headers.get("Host") || "";
  const hostWithoutPort = host.split(":")[0].toLowerCase();
  const hostParts = hostWithoutPort.split(".");

  if (hostParts.length >= 3) {
    const sub = hostParts[0];
    if (sub !== "www" && sub !== "api" && sub !== "admin" && sub !== "cottanbackend") {
      return sub;
    }
  }

  const origin = request.headers.get("Origin") || request.headers.get("Referer") || "";
  if (origin) {
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      const originParts = originHost.split(".");
      if (originParts.length >= 3) {
        const sub = originParts[0];
        if (sub !== "www" && sub !== "api" && sub !== "cottanbackend") {
          return sub;
        }
      }
    } catch (e) {}
  }

  const url = new URL(request.url);
  const queryTenant = url.searchParams.get("pharmacy") || url.searchParams.get("p_id") || url.searchParams.get("p");
  if (queryTenant && queryTenant.trim()) return queryTenant.trim().toLowerCase();

  return strict ? "" : DEFAULT_TENANT_ID;
}

// ================= 3. معالجة وثائق Firestore =================
function parseFirestoreValue(val) {
  if (val === null || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return parseInt(val.integerValue, 10);
  if ("doubleValue" in val) return parseFloat(val.doubleValue);
  if ("booleanValue" in val) return val.booleanValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("mapValue" in val) return parseFirestoreDocument(val.mapValue.fields);
  if ("arrayValue" in val) {
    return (val.arrayValue.values || []).map(item => {
      const parsed = parseFirestoreValue(item);
      return parsed === undefined ? null : parsed;
    });
  }
  return undefined;
}

function parseFirestoreDocument(fields) {
  if (!fields) return {};
  const result = {};
  for (const [key, val] of Object.entries(fields)) {
    const parsed = parseFirestoreValue(val);
    if (parsed !== undefined) result[key] = parsed;
  }
  return result;
}

// 🔐 كل قراءات الووركر من Firestore تتم بحساب الخدمة (Admin) عند توفره، فلا حاجة لقواعد قراءة عامة.
let GLOBAL_ENV = null;
async function fsRead(url) {
  if (GLOBAL_ENV && GLOBAL_ENV.FIREBASE_SERVICE_ACCOUNT) {
    try {
      const token = await getAdminAccessToken(GLOBAL_ENV);
      return await fetch(url, { headers: { "Authorization": `Bearer ${token}` } });
    } catch (e) { console.warn("fsRead admin token failed, falling back to API key:", e.message); }
  }
  return await fetch(url + (url.includes("?") ? "&" : "?") + `key=${FIREBASE_API_KEY}`);
}

async function fetchFirestoreDoc(docPath) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${docPath}`;
    const res = await fsRead(url);
    if (!res.ok) return null;
    const data = await res.json();
    return parseFirestoreDocument(data.fields);
  } catch (e) {
    return null;
  }
}

// كاش بالذاكرة (دقيقتان) لبيانات الصيدلية؛ النتيجة السلبية تُخزَّن دقيقة.
async function fetchFullPharmacyDataCached(tenantId, env) {
  const hit = pharmacyCache.get(tenantId);
  if (hit && hit.expires > Date.now()) return hit.data;
  const data = await fetchFullPharmacyData(tenantId, env);
  if (pharmacyCache.size > 300) pharmacyCache.clear();
  pharmacyCache.set(tenantId, { data, expires: Date.now() + (data ? 120000 : 60000) });
  return data;
}

async function fetchFullPharmacyData(tenantId, env) {
  try {
    const publicData = await fetchFirestoreDoc(`pharmacies/${tenantId}`);
    if (!publicData) return null;

    let privateData = null;
    if (env.FIREBASE_SERVICE_ACCOUNT) {
      try {
        const doc = await firestoreAdminRequest("GET", `pharmacies/${tenantId}/private_settings/config`, env);
        if (doc && doc.fields) privateData = parseFirestoreDocument(doc.fields);
      } catch (e) {
        console.warn("Private settings admin fetch failed:", e.message);
      }
    }

    const defaultBot = env.DEFAULT_BOT_TOKEN || "";
    const defaultChat = env.DEFAULT_CHAT_ID || "";

    return {
      id: tenantId,
      ...publicData,
      telegramConfig: (privateData && privateData.telegramConfig && privateData.telegramConfig.botToken)
        ? privateData.telegramConfig
        : { botToken: defaultBot, chatId: defaultChat, enabled: !!(defaultBot && defaultChat) },
      subscriptionPrice: (privateData && privateData.subscriptionPrice) ? privateData.subscriptionPrice : (publicData.subscriptionPrice || 50000),
      maxPriceCap: (privateData && privateData.maxPriceCap) ? privateData.maxPriceCap : (publicData.maxPriceCap || 150000)
    };
  } catch (err) {
    console.error("Fetch Pharmacy Error:", err);
    return null;
  }
}

async function verifyAuthToken(request) {
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "").trim();

  try {
    return await verifyFirebaseIdTokenSignature(token);
  } catch (e) {
    console.warn("Token verification failed:", e.message);
    return null;
  }
}

function base64UrlDecodeToString(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function base64UrlToArrayBuffer(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

let cachedGoogleJwks = null;
let cachedGoogleJwksAt = 0;

async function verifyFirebaseIdTokenSignature(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token format");
  const [headerB64, payloadB64, signatureB64] = parts;

  const header = JSON.parse(base64UrlDecodeToString(headerB64));
  const payload = JSON.parse(base64UrlDecodeToString(payloadB64));

  const now = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < now) throw new Error("Token expired");
  if (!payload.iat || payload.iat > now + 300) throw new Error("Token issued in the future");
  if (payload.aud !== FIREBASE_PROJECT_ID) throw new Error("Invalid audience: " + payload.aud);
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) throw new Error("Invalid issuer: " + payload.iss);
  if (!payload.sub) throw new Error("Missing subject claim");

  const now2 = Math.floor(Date.now() / 1000);
  if (!cachedGoogleJwks || (now2 - cachedGoogleJwksAt) > 3600) {
    const jwksRes = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
    if (!jwksRes.ok) throw new Error("Could not fetch Google public keys");
    cachedGoogleJwks = await jwksRes.json();
    cachedGoogleJwksAt = now2;
  }

  const jwk = (cachedGoogleJwks.keys || []).find(k => k.kid === header.kid);
  if (!jwk) {
    const freshRes = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
    cachedGoogleJwks = await freshRes.json();
    cachedGoogleJwksAt = now2;
    const freshJwk = (cachedGoogleJwks.keys || []).find(k => k.kid === header.kid);
    if (!freshJwk) throw new Error("Unknown key ID: " + header.kid);
    return await verifySignatureWithJwk(freshJwk, headerB64, payloadB64, signatureB64, payload);
  }

  return await verifySignatureWithJwk(jwk, headerB64, payloadB64, signatureB64, payload);
}

async function verifySignatureWithJwk(jwk, headerB64, payloadB64, signatureB64, payload) {
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToArrayBuffer(signatureB64);

  const isValid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signature, signedData);
  if (!isValid) throw new Error("Invalid token signature");

  return { localId: payload.user_id || payload.sub, email: payload.email || "", emailVerified: payload.email_verified === true };
}

// ================= 4. جدار الحماية ومعدل الطلبات =================
const inMemoryLogs = [];
function getClientIP(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "127.0.0.1";
}

// 🛡️ محدِّد معدل بالذاكرة (لكل نسخة Worker) بلا أي كتابة KV.
const memBuckets = new Map();
function memRateLimit(key, maxRequests, windowSeconds) {
  const now = Date.now();
  if (memBuckets.size > 4000) {
    for (const [k, v] of memBuckets) if (v.resetAt <= now) memBuckets.delete(k);
    if (memBuckets.size > 8000) memBuckets.clear();
  }
  let b = memBuckets.get(key);
  if (!b || b.resetAt <= now) { b = { count: 0, resetAt: now + windowSeconds * 1000 }; memBuckets.set(key, b); }
  b.count++;
  return b.count <= maxRequests;
}

async function checkRateLimitKV(env, key, maxRequests, windowSeconds) {
  if (!memRateLimit("m:" + key, maxRequests, windowSeconds)) return false;
  if (!env.RATE_LIMIT_KV) return env.REQUIRE_SECURITY !== "1";
  try {
    const now = Math.floor(Date.now() / 1000);
    const windowId = Math.floor(now / windowSeconds);
    const kvKey = `rl:${key}:${windowId}`;
    const current = await env.RATE_LIMIT_KV.get(kvKey);
    const count = current ? parseInt(current, 10) : 0;
    if (count >= maxRequests) return false;
    await env.RATE_LIMIT_KV.put(kvKey, String(count + 1), { expirationTtl: windowSeconds + 30 });
    return true;
  } catch (e) {
    return true;
  }
}

// سجل التدقيق الدائم: كل حدث مفتاح KV مستقل مع بياناته داخل metadata.
const AUDIT_TTL_SECONDS = 60 * 60 * 24 * 30;
function getAuditKV(env) {
  return (env && (env.AUDIT_LOG_KV || env.ERROR_LOG_KV)) || null;
}

function recordAuditLog(env, ctx, action, details, adminEmail, ip, tenantId) {
  const logEntry = {
    id: "log_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
    tenantId: tenantId || "general",
    action: String(action),
    details: String(details),
    adminEmail: adminEmail || SUPER_ADMIN_EMAIL,
    timestamp: new Date().toISOString(),
    ip: String(ip)
  };
  inMemoryLogs.unshift(logEntry);
  if (inMemoryLogs.length > 250) inMemoryLogs.pop();

  const kv = getAuditKV(env);
  if (kv && ctx && typeof ctx.waitUntil === "function") {
    try {
      const revTs = String(9999999999999 - Date.now()).padStart(13, "0");
      const safeTenant = String(logEntry.tenantId).slice(0, 60);
      const key = `audit:${safeTenant}:${revTs}:${Math.random().toString(36).slice(2, 7)}`;
      ctx.waitUntil(
        kv.put(key, "1", {
          expirationTtl: AUDIT_TTL_SECONDS,
          metadata: {
            t: safeTenant,
            a: logEntry.action.slice(0, 60),
            d: logEntry.details.slice(0, 160),
            e: String(logEntry.adminEmail).slice(0, 60),
            ts: logEntry.timestamp,
            ip: logEntry.ip.slice(0, 45)
          }
        }).catch(() => {})
      );
    } catch (e) { /* غير حرج */ }
  }
}

async function readAuditLogs(env, tenantFilter) {
  const kv = getAuditKV(env);
  if (!kv) {
    return tenantFilter ? inMemoryLogs.filter(l => l.tenantId === tenantFilter) : inMemoryLogs;
  }
  try {
    const prefix = tenantFilter ? `audit:${tenantFilter}:` : "audit:";
    const list = await kv.list({ prefix, limit: tenantFilter ? 200 : 1000 });
    const logs = list.keys
      .filter(k => k.metadata)
      .map(k => ({
        id: k.name,
        tenantId: k.metadata.t || "general",
        action: k.metadata.a || "",
        details: k.metadata.d || "",
        adminEmail: k.metadata.e || "",
        timestamp: k.metadata.ts || "",
        ip: k.metadata.ip || ""
      }))
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return tenantFilter ? logs : logs.slice(0, 250);
  } catch (e) {
    return tenantFilter ? inMemoryLogs.filter(l => l.tenantId === tenantFilter) : inMemoryLogs;
  }
}

// ================= 4أ. صلاحية مشرف الصيدلية =================
// owner/manager/admin = أونر | cosmetics/pharmacist = كوزمتك | shift/staff = شفت (قراءة طلبات فقط)
function normalizeStaffRoleWorker(role) {
  const r = String(role || "").toLowerCase();
  if (r === "owner" || r === "manager" || r === "admin") return "owner";
  if (r === "cosmetics" || r === "pharmacist") return "cosmetics";
  if (r === "shift" || r === "staff") return "shift";
  return "";
}

async function readStaffRole(env, tenantId, email) {
  try {
    const staffDoc = await firestoreAdminRequest("GET", `pharmacies/${tenantId}/staff/${email.replace(/[^a-z0-9]/g, "_")}`, env);
    if (staffDoc && staffDoc.fields) {
      const sd = parseFirestoreDocument(staffDoc.fields);
      // 🛡️ تصادم المعرّفات: إن سُجّل إيميل بالمستند يجب أن يطابق المستخدم
      if (sd.email && String(sd.email).toLowerCase().trim() !== String(email).toLowerCase().trim()) return "";
      return normalizeStaffRoleWorker(sd.role);
    }
  } catch (e) { /* فشل القراءة = بلا صلاحية */ }
  return "";
}

const COSMETICS_ALLOWED_ADMIN_ROUTES = new Set(["/api/admin/catalog/update-item", "/api/admin/catalog/rebuild", "/api/admin/ai/product-from-image"]);

async function authorizeTenantAdmin(request, env, tenantId, pharmacy, { allowCosmetics = false } = {}) {
  const user = await verifyAuthToken(request);
  if (!user || !user.emailVerified || !user.email) return null;
  const email = user.email.toLowerCase().trim();
  if (email === SUPER_ADMIN_EMAIL.toLowerCase().trim()) return user;
  if (pharmacy && pharmacy.adminEmail && email === String(pharmacy.adminEmail).toLowerCase().trim()) return user;
  try {
    const role = await readStaffRole(env, tenantId, email);
    if (role === "owner" || (allowCosmetics && role === "cosmetics")) return user;
  } catch (e) { /* غير مصرَّح */ }
  return null;
}

function detectImageType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return { mime: "image/jpeg", ext: "jpg" };
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return { mime: "image/webp", ext: "webp" };
  return null;
}

// ================= 4ب. أدوات تيليجرام الآمنة =================
function escapeTgMarkdown(value) {
  return String(value === null || value === undefined ? "" : value).replace(/([_*`\[\]])/g, "\\$1");
}

function cleanTgCode(value) {
  return String(value === null || value === undefined ? "" : value).replace(/[`\\]/g, "");
}

function safeUrlForTg(value) {
  try {
    const u = new URL(String(value));
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    return u.toString().replace(/\(/g, "%28").replace(/\)/g, "%29");
  } catch (e) {
    return "";
  }
}

async function sendTelegramMessage(botToken, chatId, markdownText) {
  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const post = async (payload) => {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return await r.json().catch(() => ({ ok: false }));
  };

  const first = await post({ chat_id: chatId, text: markdownText.slice(0, 4000), parse_mode: "Markdown" });
  if (first && first.ok) return first;

  const plain = markdownText.replace(/\\([_*`\[\]])/g, "$1").replace(/[*`]/g, "");
  return await post({ chat_id: chatId, text: plain.slice(0, 4000) });
}

// ================= 4ج. تقييم الكوبون =================
function evaluateCoupon(coupon, subtotal) {
  if (!coupon || coupon.active !== true) return { ok: false, status: 404, message: "❌ كود الخصم غير صحيح أو غير مفعّل" };

  const iraqToday = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  if (coupon.expiry && String(coupon.expiry).slice(0, 10) < iraqToday) {
    return { ok: false, status: 404, message: "❌ انتهت صلاحية كود الخصم" };
  }
  if (coupon.expiresAt) {
    const expiry = new Date(coupon.expiresAt);
    if (!isNaN(expiry.getTime()) && expiry.getTime() < Date.now()) return { ok: false, status: 404, message: "❌ انتهت صلاحية كود الخصم" };
  }
  const maxUses = Number(coupon.maxUses || 0);
  if (maxUses > 0 && Number(coupon.usedCount || 0) >= maxUses) {
    return { ok: false, status: 404, message: "❌ استُنفدت مرات استخدام هذا الكود" };
  }
  const minSpend = Number(coupon.minSpend || coupon.minOrderAmount || 0);
  if (minSpend > 0 && subtotal < minSpend) {
    return { ok: false, status: 400, message: `الحد الأدنى للطلب لاستخدام هذا الكود هو ${minSpend.toLocaleString()} د.ع` };
  }

  let discount = coupon.type === "percentage"
    ? Math.round((subtotal * Number(coupon.value || 0)) / 100)
    : Number(coupon.value || 0);
  discount = Math.max(0, Math.min(subtotal, Number.isFinite(discount) ? discount : 0));
  return { ok: true, discount };
}

// ================= 5. بناء وتخزين كتالوج R2 السحابي =================
async function buildAndStoreTenantCatalog(tenantId, env) {
  if (!env.MY_BUCKET) return null;
  const products = [];
  let pageToken = null;
  for (let page = 0; page < CATALOG_MAX_PAGES; page++) {
    let url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/pharmacies/${tenantId}/products?pageSize=${CATALOG_PAGE_SIZE}`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const res = await fsRead(url);
    if (!res.ok) return page === 0 ? null : (() => { throw new Error("تعذر إكمال قراءة المنتجات"); })();
    const data = await res.json();
    (data.documents || []).forEach(doc => {
      const p = parseFirestoreDocument(doc.fields);
      const parts = doc.name.split('/');
      p.id = parts[parts.length - 1];
      if (p.isDeleted !== true) products.push(p);
    });
    pageToken = data.nextPageToken || null;
    if (!pageToken) break;
  }

  // fullBuiltAt = وقت آخر بناء كامل من Firestore (عليه يُبنى تجديد منتصف الليل)
  await env.MY_BUCKET.put(`catalog_${tenantId}.json`, JSON.stringify(products), {
    httpMetadata: { contentType: "application/json" },
    customMetadata: { fullBuiltAt: new Date(Date.now()).toISOString() }
  });

  return products;
}

// ================= 5هـ. كاش بنك المنتجات المركزي المشترك =================
async function buildAndStoreMasterCatalog(env) {
  if (!env.MY_BUCKET) return null;
  const allProducts = [];
  let pageToken = null;

  do {
    let url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/system/master_catalog/products?pageSize=300`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const res = await fsRead(url);
    if (!res.ok) break;
    const data = await res.json();
    const documents = data.documents || [];
    documents.forEach(doc => {
      const p = parseFirestoreDocument(doc.fields);
      const parts = doc.name.split('/');
      p.id = parts[parts.length - 1];
      allProducts.push(p);
    });
    pageToken = data.nextPageToken || null;
  } while (pageToken);

  await env.MY_BUCKET.put("master_catalog.json", JSON.stringify(allProducts), {
    httpMetadata: { contentType: "application/json" }
  });

  return allProducts;
}

// مفتاح الكاش مرتبط بـ ETag ملف R2 نفسه؛ الحذف هنا تنظيف للنسخة المحلية القديمة فقط.
async function purgeMasterCatalogCache(env, requestUrl) {
  try {
    const cache = caches.default;
    const url = new URL("/api/master-catalog", requestUrl);
    await cache.delete(new Request(url.toString()));
  } catch (e) { /* غير حرج */ }
}

// ================= 5و. لقطة المتجر للزوار (/api/storefront) =================
const IRAQ_UTC_OFFSET_MS = 3 * 3600 * 1000; // العراق UTC+3 بلا توقيت صيفي
function lastIraqMidnightMs(now = Date.now()) {
  const shifted = new Date(now + IRAQ_UTC_OFFSET_MS);
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - IRAQ_UTC_OFFSET_MS;
}
function isBuiltBeforeLastMidnight(builtAtMs, now = Date.now()) {
  return !builtAtMs || builtAtMs < lastIraqMidnightMs(now);
}
const CATALOG_PAGE_SIZE = 300;
const CATALOG_MAX_PAGES = 10; // حتى 3000 منتج لكل صيدلية
const BROWSER_CACHE_SECONDS = 120;
const catalogRebuilding = new Set();
const pharmacyCache = new Map();
const storefrontRebuilding = new Set();
const domainLookupCache = new Map();

// 🛡️ الصيدلية المعروفة (لها لقطة بـR2) تمر بلا قراءة Firestore، والمجهولة تُفحص بقراءة واحدة (تُخزَّن) وبحد 30 اسماً/دقيقة لكل IP.
const tenantExistsCache = new Map();
async function tenantExistsCached(env, tenantId, clientIP) {
  const strictMode = env.STRICT_TENANTS === "1" || env.STRICT_TENANTS === "true";
  if (tenantId === DEFAULT_TENANT_ID && !strictMode) return true;
  const hit = tenantExistsCache.get(tenantId);
  if (hit && hit.expires > Date.now()) return hit.ok;
  let ok = false;
  if (env.MY_BUCKET) {
    try { ok = !!(await env.MY_BUCKET.head(`storefront_${tenantId}.json`)); } catch (e) { /* نتابع للفحص الأدق */ }
  }
  if (!ok) {
    if (!memRateLimit(`tx:${clientIP}`, 30, 60)) return "throttled";
    ok = !!(await fetchFirestoreDoc(`pharmacies/${tenantId}`));
  }
  if (tenantExistsCache.size > 2000) tenantExistsCache.clear();
  tenantExistsCache.set(tenantId, { ok, expires: Date.now() + (ok ? 300000 : 60000) });
  return ok;
}

async function listFirestoreCollectionPublic(path, query = "", pageSize = 300) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}?pageSize=${pageSize}${query}`;
  const res = await fsRead(url);
  if (!res.ok) return null;
  const data = await res.json();
  return (data.documents || []).map(doc => {
    const item = parseFirestoreDocument(doc.fields);
    const parts = doc.name.split("/");
    if (!item.id) item.id = parts[parts.length - 1];
    return item;
  });
}

async function buildAndStoreStorefront(tenantId, env) {
  if (!env.MY_BUCKET) return null;
  const [pharmacy, categories, bundles, notifications] = await Promise.all([
    fetchFirestoreDoc(`pharmacies/${tenantId}`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/categories`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/bundles`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/notifications`, "&orderBy=createdAt%20desc", 20).then(r => r && r.slice(0, 20))
  ]);
  // فشل جلب الأساس = لا نستبدل نسخة سليمة موجودة بنسخة ناقصة
  if (!pharmacy) return null;
  // 🔐 لا نكشف إيميل مالك الصيدلية للزوار: يُرسل مجزَّأً (SHA-256) فقط
  if (pharmacy.adminEmail) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(pharmacy.adminEmail).toLowerCase().trim()));
    pharmacy.adminEmailHash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
    delete pharmacy.adminEmail;
  }
  const snapshot = {
    pharmacy,
    categories: categories || [],
    bundles: bundles || [],
    notifications: notifications || [],
    builtAt: new Date().toISOString()
  };
  // 🎨 التصميم المنشور (v2) فقط — المسودة لا تدخل اللقطة أبداً. أي فشل بالقراءة = لقطة بلا تصميم v2 (المتجر يعمل كما هو).
  const publishedDesign = await readPublishedDesignForSnapshot(env, tenantId);
  if (publishedDesign) { snapshot.design = publishedDesign.design; snapshot.designMeta = { version: publishedDesign.version, publishedAt: publishedDesign.publishedAt }; }
  await env.MY_BUCKET.put(`storefront_${tenantId}.json`, JSON.stringify(snapshot), {
    httpMetadata: { contentType: "application/json" }
  });
  return snapshot;
}

// يخدم ملف JSON من R2 بـ ETag: 304 بلا جسم إن لم يتغيّر، وكاش حافة مفتاحه مرتبط بالـETag.
async function serveVersionedR2Json(request, env, ctx, r2Key, headObj, extraHeaders = {}) {
  const url = new URL(request.url);
  const etag = headObj.httpEtag;
  const norm = (x) => String(x || "").trim().replace(/^W\//, "");
  const baseHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "ETag": etag,
    "Cache-Control": `public, max-age=${BROWSER_CACHE_SECONDS}, must-revalidate`,
    ...extraHeaders,
    ...getCorsHeaders(request)
  };
  const clientTags = (request.headers.get("If-None-Match") || "").split(",").map(norm);
  if (clientTags.includes(norm(etag))) return new Response(null, { status: 304, headers: baseHeaders });

  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/__cache/${encodeURIComponent(r2Key)}/${etag.replace(/[^A-Za-z0-9]/g, "")}`);
  const cached = await cache.match(cacheKey).catch(() => null);
  if (cached) return new Response(cached.body, { status: 200, headers: { ...baseHeaders, "X-Cache-Status": "HIT" } });

  const obj = await env.MY_BUCKET.get(r2Key);
  const body = obj ? await obj.text() : "[]";
  ctx.waitUntil(cache.put(cacheKey, new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=604800" }
  })).catch(() => {}));
  return new Response(body, { status: 200, headers: { ...baseHeaders, "X-Cache-Status": "MISS" } });
}

// 🔒 قراءة-تعديل-كتابة آمنة لملفات JSON في R2 (الكتابة مشروطة بـ ETag، وتُعاد العملية عند التعارض)
async function r2UpdateJson(env, key, mutator, retries = 5) {
  for (let attempt = 0; attempt < retries; attempt++) {
    const obj = await env.MY_BUCKET.get(key);
    let arr = null;
    if (obj) { try { arr = JSON.parse(await obj.text()); } catch (e) { arr = null; } }
    const next = mutator(arr);
    if (next === undefined || next === null) return { ok: false, reason: "no-change" };
    const options = { httpMetadata: { contentType: "application/json" } };
    if (obj && obj.customMetadata) options.customMetadata = obj.customMetadata;
    if (obj && obj.etag) options.onlyIf = { etagMatches: obj.etag };
    const res = await env.MY_BUCKET.put(key, JSON.stringify(next), options);
    if (res !== null) return { ok: true, value: next };
    await new Promise(r => setTimeout(r, 20 + Math.floor(Math.random() * 60)));
  }
  return { ok: false, reason: "conflict" };
}

const CATALOG_PATCH_MAX_BYTES = 600000; // فوق هذا الحجم يتجاوز التفكيك/التسلسل 10ms CPU بالخطة المجانية
async function patchCatalogStockInR2(env, tenantId, stockUpdates) {
  if (!env.MY_BUCKET || !stockUpdates || !Object.keys(stockUpdates).length) return;
  try {
    const head = await env.MY_BUCKET.head(`catalog_${tenantId}.json`);
    if (head && head.size > CATALOG_PATCH_MAX_BYTES && env.WORKERS_PAID !== "1") { console.warn("catalog too large for per-order patch; skipped"); return; }
  } catch (e) { /* نتابع */ }
  await r2UpdateJson(env, `catalog_${tenantId}.json`, (arr) => {
    if (!Array.isArray(arr)) return null;
    let changed = false;
    for (const p of arr) {
      const u = stockUpdates[String(p.id)];
      if (u) { p.stockQuantity = u.stockQuantity; p.inStock = u.inStock; p.orderCount = u.orderCount; changed = true; }
    }
    return changed ? arr : null;
  });
}

// ================= 5ز. إدارة بنك المنتجات بالجملة =================
const CATALOG_SOFT_LIMIT = 1500;
const ABSOLUTE_MAX_UNIT_PRICE = 50000000; // 50 مليون د.ع للوحدة
const MASTER_FIELD_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function sanitizeMasterDocId(id) {
  return String(id).trim().replace(/[\/\\?#%\s]+/g, "_").replace(/^\.+$/, "_").slice(0, 120);
}

function normalizeMasterItem(raw, nowIso) {
  const id = raw.id ? sanitizeMasterDocId(raw.id) : ("item_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3));
  const data = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (!MASTER_FIELD_KEY_RE.test(k) || v === undefined || v === null || typeof v === "function") continue;
    if (k === "updatedAt") continue;
    data[k] = v;
  }
  data.id = id;
  data.name = String(raw.name || "بدون اسم").slice(0, 300);
  data.brand = raw.brand || "عام";
  data.category = raw.category || "face";
  data.size = raw.size || "عبوة قياسية";
  data.price = Number(raw.price || raw.suggestedPrice || 0) || 0;
  data.suggestedPrice = Number(raw.suggestedPrice || raw.price || 0) || 0;
  data.stockQuantity = Number(raw.stockQuantity !== undefined && raw.stockQuantity !== "" ? raw.stockQuantity : 10) || 0;
  data.inStock = raw.inStock !== false && raw.inStock !== "false";
  data.description = raw.description || "";
  data.ingredients = raw.ingredients || "";
  data.barcode = raw.barcode ? String(raw.barcode) : "";
  data.imageUrl = raw.imageUrl || "";
  data.updatedAt = nowIso;
  return { id, data };
}

async function firestoreCommitPlain(env, writes) {
  const accessToken = await getAdminAccessToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "فشل تثبيت الدفعة");
  return data;
}

async function listMasterCatalogIds(env, maxDocs) {
  const accessToken = await getAdminAccessToken(env);
  const ids = [];
  let pageToken = null;
  do {
    let url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/system/master_catalog/products?pageSize=300&mask.fieldPaths=id`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const res = await fetch(url, { headers: { "Authorization": `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error("تعذر سرد أصناف بنك المنتجات");
    const data = await res.json();
    (data.documents || []).forEach(d => { const parts = d.name.split("/"); ids.push(parts[parts.length - 1]); });
    pageToken = data.nextPageToken || null;
  } while (pageToken && ids.length < maxDocs);
  return { ids: ids.slice(0, maxDocs), more: !!pageToken || ids.length > maxDocs };
}

async function updateMasterR2(env, mutator) {
  const res = await r2UpdateJson(env, "master_catalog.json", (arr) => mutator(Array.isArray(arr) ? arr : []));
  if (!res.ok && res.reason === "conflict") throw new Error("تعارض بتحديث كاش البنك، أعيدي المحاولة");
  return res.value || [];
}

// ================= 5ح. إلغاء الطلب مع إرجاع المخزون =================
async function firestorePatchFields(env, docPath, fieldsObj, maskPaths) {
  const accessToken = await getAdminAccessToken(env);
  const mask = maskPaths.map(f => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join("&");
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${docPath}?${mask}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreFields(fieldsObj) })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "فشل التحديث");
  return data;
}

// معاملة ذرية: تغيير الحالة + إرجاع كميات المنتجات (والمنتجات داخل البكجات) + إنقاص عدّاد الطلبات. آمنة ضد التكرار.
async function cancelOrderAndRestoreStock(env, tenantId, orderId, opts) {
  const orderPath = `pharmacies/${tenantId}/orders/${orderId}`;
  const txId = await firestoreBeginTransaction(env);
  const first = await firestoreBatchGet(env, [orderPath], txId);
  const order = first[orderPath];
  if (!order) return { ok: false, code: 404, message: "الطلب غير موجود" };

  if (opts.requireUserId !== undefined && (!order.userId || order.userId !== opts.requireUserId)) {
    return { ok: false, code: 403, message: "هذا الطلب لا يخص حسابكِ" };
  }
  const currentStatus = String(order.status || "");
  if (currentStatus.includes("ملغي")) return { ok: true, already: true, message: "الطلب ملغي مسبقاً", stockPatch: {} };
  if (opts.customerOnly && !currentStatus.includes("المعالجة")) {
    return { ok: false, code: 409, message: "لا يمكن إلغاء الطلب بعد بدء الشحن، تواصلي مع الصيدلية" };
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const directIds = [...new Set(items.filter(it => !it.isBundle && it.id).map(it => String(it.id)))];
  const bundleIds = [...new Set(items.filter(it => it.isBundle && it.id).map(it => String(it.id).replace("bundle_", "")))];
  const bundleMap = bundleIds.length ? await firestoreBatchGet(env, bundleIds.map(id => `pharmacies/${tenantId}/bundles/${id}`), txId) : {};

  const restore = {};
  for (const it of items) {
    const qty = Number(it.quantity || 1);
    if (!it.isBundle) { restore[String(it.id)] = (restore[String(it.id)] || 0) + qty; continue; }
    const b = bundleMap[`pharmacies/${tenantId}/bundles/${String(it.id).replace("bundle_", "")}`];
    if (b && Array.isArray(b.productIds)) b.productIds.forEach(pid => { restore[String(pid)] = (restore[String(pid)] || 0) + qty; });
  }
  const productPaths = Object.keys(restore).map(id => `pharmacies/${tenantId}/products/${id}`);
  const productMap = productPaths.length ? await firestoreBatchGet(env, productPaths, txId) : {};

  const newStatus = opts.newStatus || "طلب ملغي من قبل الزبون ❌";
  const writes = [{
    update: {
      name: docFullName(orderPath),
      fields: toFirestoreFields({ status: newStatus, cancelledAt: new Date(), stockRestored: true })
    },
    updateMask: { fieldPaths: ["status", "cancelledAt", "stockRestored"] },
    currentDocument: { exists: true }
  }];
  const stockPatch = {};
  for (const [pid, qty] of Object.entries(restore)) {
    const pd = productMap[`pharmacies/${tenantId}/products/${pid}`];
    if (!pd || pd.stockQuantity === undefined) continue;
    const ns = Number(pd.stockQuantity) + qty;
    const oc = Math.max(0, Number(pd.orderCount || 0) - qty);
    writes.push({
      update: { name: docFullName(`pharmacies/${tenantId}/products/${pid}`), fields: toFirestoreFields({ stockQuantity: ns, inStock: ns > 0, orderCount: oc }) },
      updateMask: { fieldPaths: ["stockQuantity", "inStock", "orderCount"] },
      currentDocument: { exists: true }
    });
    stockPatch[pid] = { stockQuantity: ns, inStock: ns > 0, orderCount: oc };
  }
  await firestoreCommitTransaction(env, writes, txId);
  return { ok: true, stockPatch, message: "تم إلغاء الطلب وإرجاع المنتجات للمخزون" };
}

const ORDER_STATUSES_ALLOWED = [
  "قيد المعالجة والتجهيز 🚚", "تم الشحن مع المندوب 🛵", "تم التسليم بنجاح ✅", "طلب ملغي من قبل الزبون ❌", "طلب ملغي ❌"
];

// ================= 5ط. تجزئة الرمز السري (PIN) =================
async function hashPinSecure(pin, salt, env) {
  if (env && env.PIN_PEPPER) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.PIN_PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${salt}:${pin}`));
    return "h2:" + [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return await hashPin(pin, salt);
}

function safeEqualStrings(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// 🛡️ Cloudflare Turnstile: يُفعَّل تلقائياً عند ضبط TURNSTILE_SECRET. بدونه تمرّ الطلبات.
async function verifyTurnstile(env, cfToken, ip) {
  if (!env.TURNSTILE_SECRET) return env.REQUIRE_SECURITY !== "1";
  const token = String(cfToken || "");
  if (!token) return false;
  try {
    const vf = new URLSearchParams();
    vf.set("secret", env.TURNSTILE_SECRET);
    vf.set("response", token);
    if (ip) vf.set("remoteip", ip);
    const vr = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: vf });
    return !!((await vr.json()).success);
  } catch (e) { return false; }
}

// 🔒 قراءة عدّاد المحاولات دون زيادته (للقفل بعد الفشل)
async function peekRateLimitKV(env, key, windowSeconds) {
  let n = 0;
  const b = memBuckets.get("m:" + key);
  if (b && b.resetAt > Date.now()) n = b.count;
  if (env && env.RATE_LIMIT_KV) {
    try {
      const windowId = Math.floor(Math.floor(Date.now() / 1000) / windowSeconds);
      const cur = await env.RATE_LIMIT_KV.get(`rl:${key}:${windowId}`);
      if (cur) n = Math.max(n, parseInt(cur, 10) || 0);
    } catch (e) { /* غير حرج */ }
  }
  return n;
}

// 🚨 تنبيه فوري لمالك المنصة على تيليجرام عند أخطاء الووركر (مرة كل 5 دقائق كحد أقصى لكل نسخة)
let lastOwnerAlertAt = 0;
function alertOwner(env, ctx, text) {
  try {
    const now = Date.now();
    if (now - lastOwnerAlertAt < 5 * 60 * 1000) return;
    const bot = env && env.DEFAULT_BOT_TOKEN, chat = env && env.DEFAULT_CHAT_ID;
    if (!bot || !chat) return;
    lastOwnerAlertAt = now;
    const p = sendTelegramMessage(bot, chat, "🚨 *تنبيه من الووركر*\n" + escapeTgMarkdown(String(text)).slice(0, 800)).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
  } catch (e) { /* غير حرج */ }
}

// 📅 تاريخ اليوم بتوقيت العراق (UTC+3)
function iraqTodayStr() {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

// ☎️ تحويل الرقم العراقي لصيغة دولية لروابط واتساب
function toIntlPhone(p) {
  const d = String(p || "").replace(/[^0-9]/g, "");
  if (d.startsWith("964")) return d;
  if (d.startsWith("0")) return "964" + d.slice(1);
  return d;
}

// 🔎 استعلام Firestore منظَّم (runQuery) بحساب الخدمة
async function firestoreRunQuery(env, parentPath, structuredQuery) {
  const accessToken = await getAdminAccessToken(env);
  const base = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const url = parentPath ? `${base}/${parentPath}:runQuery` : `${base}:runQuery`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery })
  });
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error((data && data.error && data.error.message) || "فشل الاستعلام");
  return data.filter(r => r.document).map(r => r.document);
}

// ================= 5ب. بناء وتخزين كاش الثيم =================
async function buildAndStoreTenantTheme(tenantId, env) {
  const publicData = await fetchFirestoreDoc(`pharmacies/${tenantId}`);
  if (!publicData) return null;

  const theme = {
    id: tenantId,
    name: publicData.name || '',
    templateId: publicData.templateId || 'template_default',
    primaryColor: publicData.primaryColor || '#E85D8A',
    pageBgColor: /^#[0-9A-Fa-f]{6}$/.test(publicData.pageBgColor || '') ? publicData.pageBgColor : '',
    secondaryColor: /^#[0-9A-Fa-f]{6}$/.test(publicData.secondaryColor || '') ? publicData.secondaryColor : '',
    cardColor: /^#[0-9A-Fa-f]{6}$/.test(publicData.cardColor || '') ? publicData.cardColor : '',
    textColor: /^#[0-9A-Fa-f]{6}$/.test(publicData.textColor || '') ? publicData.textColor : '',
    logoUrl: publicData.logoUrl || '',
    bannerImgUrl: publicData.bannerImgUrl || '',
    announcementText: publicData.announcementText || '',
    showAnnouncement: publicData.showAnnouncement !== false,
    showPharmacistBanner: publicData.showPharmacistBanner !== false,
    pharmacistCtaTitle: publicData.pharmacistCtaTitle || '',
    pharmacistCtaDesc: publicData.pharmacistCtaDesc || '',
    loaderImgUrl: publicData.loaderImgUrl || '',
    loaderBgColor: publicData.loaderBgColor || '',
    loaderTitle: publicData.loaderTitle || '',
    loaderCircleSize: publicData.loaderCircleSize || '',
    isActive: publicData.isActive !== false,
    subscriptionExpiry: publicData.subscriptionExpiry || '2099-12-31'
  };

  if (env.MY_BUCKET) {
    const themeKey = `theme_${tenantId}.json`;
    await env.MY_BUCKET.put(themeKey, JSON.stringify(theme), {
      httpMetadata: { contentType: "application/json" }
    });
  }

  return theme;
}

async function bumpCatalogVersion(tenantId, env) {
  try {
    const accessToken = await getAdminAccessToken(env);
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/pharmacies/${tenantId}?updateMask.fieldPaths=catalogUpdatedAt`;
    await fetch(url, {
      method: "PATCH",
      headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: toFirestoreFields({ catalogUpdatedAt: new Date() }) })
    });
  } catch (e) {
    console.warn("bumpCatalogVersion failed (non-fatal):", e.message);
  }
}

// ================= 5ج. معاملات Firestore الذرية الحقيقية =================
function docFullName(docPath) {
  return `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${docPath}`;
}

async function firestoreBeginTransaction(env) {
  const accessToken = await getAdminAccessToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:beginTransaction`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
  const data = await res.json();
  if (!data.transaction) throw new Error("تعذر بدء معاملة Firestore: " + JSON.stringify(data));
  return data.transaction;
}

async function firestoreBatchGet(env, docPaths, transactionId) {
  if (!docPaths.length) return {};
  const accessToken = await getAdminAccessToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:batchGet`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ documents: docPaths.map(docFullName), transaction: transactionId })
  });
  const data = await res.json();
  const resultMap = {};
  if (Array.isArray(data)) {
    for (const item of data) {
      if (item.found && item.found.name) {
        const relPath = item.found.name.split('/documents/')[1];
        resultMap[relPath] = parseFirestoreDocument(item.found.fields);
      }
    }
  }
  return resultMap;
}

async function firestoreCommitTransaction(env, writes, transactionId) {
  const accessToken = await getAdminAccessToken(env);
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes, transaction: transactionId })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "فشل تثبيت المعاملة (تعارض محتمل — يرجى إعادة المحاولة)");
  return data;
}

// ================= 5د. نظام تتبع الأخطاء المركزي =================
async function logErrorToKV(env, tenantId, err, context) {
  if (!env || !env.ERROR_LOG_KV) return;
  try {
    const now = Date.now();
    const entry = {
      tenantId: tenantId || "unknown",
      context: String(context || ""),
      message: err && err.message ? err.message : String(err),
      stack: err && err.stack ? String(err.stack).slice(0, 2000) : "",
      timestamp: new Date(now).toISOString()
    };
    const key = `err:${now}:${Math.random().toString(36).slice(2, 8)}`;
    await env.ERROR_LOG_KV.put(key, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 14 });
  } catch (e) {}
}

// ================= 6. معالج الطلبات الرئيسي =================
export default {
  async fetch(request, env, ctx) {
    try {
      return await handleRequest(request, env, ctx);
    } catch (err) {
      let tenantId = "unknown";
      try { tenantId = extractTenantId(request); } catch (e) { /* تجاهل */ }
      console.error("Uncaught Worker Error:", err);
      ctx.waitUntil(logErrorToKV(env, tenantId, err, "top-level-uncaught"));
      alertOwner(env, ctx, `خطأ غير متوقع (${tenantId}): ${err && err.message ? err.message : err}`);
      return jsonResponse({ success: false, message: "⚠️ حدث خطأ غير متوقع بالسيرفر. تم تسجيله للمراجعة." }, 500, request);
    }
  },

  // 🌙 اختياري: Cron Trigger عند 21:00 UTC (= 12:00 ليلاً بتوقيت العراق) يجدّد الكاش قبل أي زائر.
  async scheduled(event, env, ctx) {
    GLOBAL_ENV = env;
    ctx.waitUntil(runNightlyRefresh(env, event && event.scheduledTime).catch(e => {
      console.warn("nightly refresh failed:", e && e.message);
      alertOwner(env, ctx, "فشل التجديد الليلي: " + (e && e.message));
    }));
  }
};

// 🌙 المهام المجدولة (Cron) موزَّعة بدفعات (الخطة المجانية: 50 طلباً فرعياً لكل تشغيل):
//   cron "*/10 21 * * *": كل 10 دقائق دفعة من 3 صيدليات → تجديد اللقطة والكتالوج + ملخص المخزون + إخفاء بيانات الطلبات القديمة (اختياري)
//   cron "*/10 22 * * 5" (الجمعة): نسخ احتياطي أسبوعي (يتطلب WEEKLY_BACKUP=1)
async function runNightlyRefresh(env, scheduledTime) {
  if (!env.MY_BUCKET || !env.FIREBASE_SERVICE_ACCOUNT) return;
  const when = new Date(scheduledTime || Date.now());
  const hour = when.getUTCHours();
  const slot = Math.floor(when.getUTCMinutes() / 10);
  const accessToken = await getAdminAccessToken(env);
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/pharmacies?pageSize=100&mask.fieldPaths=name`, {
    headers: { "Authorization": `Bearer ${accessToken}` }
  });
  const data = await res.json();
  const ids = (data.documents || []).map(d => d.name.split("/").pop());
  const ordered = [DEFAULT_TENANT_ID, ...ids.filter(id => id !== DEFAULT_TENANT_ID)].filter(id => ids.includes(id));

  if (hour === 22) {
    if (env.WEEKLY_BACKUP === "0") return;
    const dateStr = new Date(when.getTime() + IRAQ_UTC_OFFSET_MS).toISOString().slice(0, 10);
    for (const id of ordered.slice(slot * 5, slot * 5 + 5)) {
      try { await backupTenant(env, id, dateStr); } catch (e) { console.warn("backup failed for", id, e && e.message); }
    }
    return;
  }

  const BATCH = 3;
  for (const id of ordered.slice(slot * BATCH, slot * BATCH + BATCH)) {
    try {
      await buildAndStoreStorefront(id, env);
      const products = await buildAndStoreTenantCatalog(id, env);
      await sendInventoryDigest(env, id, products);
      await scrubOldOrderPII(env, id);
    } catch (e) { console.warn("nightly refresh failed for", id, e && e.message); }
  }
}

// 📦 ملخص يومي لمالك الصيدلية على تيليجرام: منتجات منتهية/قريبة الانتهاء (60 يوماً) ومخزون منخفض.
async function sendInventoryDigest(env, tenantId, products) {
  if (!Array.isArray(products) || !products.length) return;
  const today = iraqTodayStr();
  const in60 = new Date(Date.now() + IRAQ_UTC_OFFSET_MS + 60 * 86400000).toISOString().slice(0, 10);
  const stockOf = (p) => (p.stockQuantity !== undefined && p.stockQuantity !== null && p.stockQuantity !== "") ? Number(p.stockQuantity) : null;
  const expired = [], expiring = [];
  for (const p of products) {
    const exp = p.expiryDate ? String(p.expiryDate).slice(0, 10) : "";
    const st = stockOf(p);
    if (exp && (st === null || st > 0)) { if (exp < today) expired.push(p); else if (exp <= in60) expiring.push(p); }
  }
  const lowAny = products.some(p => { const st = stockOf(p); return st !== null && st > 0 && st <= 5; });
  if (!expired.length && !expiring.length && !lowAny) return;

  const pharmacy = await fetchFullPharmacyData(tenantId, env);
  if (!pharmacy) return;
  const threshold = pharmacy.lowStockThreshold === undefined ? 5 : (Number(pharmacy.lowStockThreshold) || 0);
  const low = threshold > 0 ? products.filter(p => { const st = stockOf(p); return st !== null && st > 0 && st <= threshold; }) : [];
  if (!expired.length && !expiring.length && !low.length) return;

  const tele = pharmacy.telegramConfig || {};
  const bot = tele.botToken || env.DEFAULT_BOT_TOKEN;
  const chat = tele.chatId || env.DEFAULT_CHAT_ID;
  if (!bot || !chat || tele.enabled === false) return;

  const fmt = (list, extra) => list.slice(0, 12).map(p => `• ${escapeTgMarkdown(p.name || p.id)}${extra(p)}`).join("\n") + (list.length > 12 ? `\n… و${list.length - 12} أخرى` : "");
  let msg = `📦 *ملخص المخزون اليومي — ${escapeTgMarkdown(pharmacy.name || tenantId)}*`;
  if (expired.length) msg += `\n\n⛔ *منتهية الصلاحية (${expired.length}):*\n` + fmt(expired, p => ` (${String(p.expiryDate).slice(0, 10)})`);
  if (expiring.length) msg += `\n\n⏳ *تنتهي خلال 60 يوماً (${expiring.length}):*\n` + fmt(expiring, p => ` (${String(p.expiryDate).slice(0, 10)})`);
  if (low.length) msg += `\n\n⚠️ *مخزون منخفض (${low.length}):*\n` + fmt(low, p => ` (بقي ${stockOf(p)})`);
  await sendTelegramMessage(bot, chat, msg);
}

// 🔏 إخفاء بيانات الزبائن الشخصية من الطلبات الأقدم من ORDER_PII_RETENTION_DAYS يوماً (معطّل افتراضياً، الحد الأدنى 30).
async function scrubOldOrderPII(env, tenantId) {
  const days = Number(env.ORDER_PII_RETENTION_DAYS || 0);
  if (!(days >= 30)) return;
  const wmKey = `retention_${tenantId}.json`;
  let watermark = new Date(0).toISOString();
  const wmObj = await env.MY_BUCKET.get(wmKey);
  if (wmObj) { try { watermark = JSON.parse(await wmObj.text()).watermark || watermark; } catch (e) { /* نبدأ من البداية */ } }
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const docs = await firestoreRunQuery(env, `pharmacies/${tenantId}`, {
    from: [{ collectionId: "orders" }],
    where: { compositeFilter: { op: "AND", filters: [
      { fieldFilter: { field: { fieldPath: "createdAt" }, op: "GREATER_THAN", value: { timestampValue: watermark } } },
      { fieldFilter: { field: { fieldPath: "createdAt" }, op: "LESS_THAN", value: { timestampValue: cutoff } } }
    ] } },
    orderBy: [{ field: { fieldPath: "createdAt" }, direction: "ASCENDING" }],
    limit: 50
  });
  if (!docs.length) return;
  const writes = docs.map(d => ({
    update: { name: d.name, fields: toFirestoreFields({ name: "—", phone: "", address: "", locationUrl: "", piiScrubbedAt: new Date() }) },
    updateMask: { fieldPaths: ["name", "phone", "address", "locationUrl", "piiScrubbedAt"] },
    currentDocument: { exists: true }
  }));
  await firestoreCommitPlain(env, writes);
  const last = docs[docs.length - 1].fields && docs[docs.length - 1].fields.createdAt;
  if (last && last.timestampValue) {
    await env.MY_BUCKET.put(wmKey, JSON.stringify({ watermark: last.timestampValue, updatedAt: new Date().toISOString() }), { httpMetadata: { contentType: "application/json" } });
  }
}

// 💾 نسخة احتياطية أسبوعية خاصة (R2: backups/{tenant}/...). تُحفظ آخر 16 ملفاً لكل صيدلية.
async function backupTenant(env, tenantId, dateStr) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const [pharmacy, categories, bundles, coupons, orderDocs] = await Promise.all([
    fetchFirestoreDoc(`pharmacies/${tenantId}`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/categories`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/bundles`),
    listFirestoreCollectionPublic(`pharmacies/${tenantId}/coupons`),
    firestoreRunQuery(env, `pharmacies/${tenantId}`, {
      from: [{ collectionId: "orders" }],
      where: { fieldFilter: { field: { fieldPath: "createdAt" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: since } } },
      limit: 1000
    }).catch(() => [])
  ]);
  const orders = orderDocs.map(d => parseFirestoreDocument(d.fields));
  await env.MY_BUCKET.put(`backups/${tenantId}/${dateStr}.json`, JSON.stringify({ tenantId, createdAt: new Date().toISOString(), pharmacy, categories, bundles, coupons, orders }), { httpMetadata: { contentType: "application/json" } });
  const cat = await env.MY_BUCKET.get(`catalog_${tenantId}.json`);
  if (cat) await env.MY_BUCKET.put(`backups/${tenantId}/${dateStr}_catalog.json`, await cat.text(), { httpMetadata: { contentType: "application/json" } });

  const listed = await env.MY_BUCKET.list({ prefix: `backups/${tenantId}/` });
  const keys = listed.objects.map(o => o.key).sort();
  const excess = keys.length - 16;
  if (excess > 0) await env.MY_BUCKET.delete(keys.slice(0, excess));
}

// ================= 6ب. مسارات الـ API =================
// GET /api/catalog
async function routeCatalog(c) {
  const { request, env, ctx, tenantId } = c;
  if (!env.MY_BUCKET) {
    return new Response("[]", { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...getCorsHeaders(request) } });
  }
  const r2FileKey = `catalog_${tenantId}.json`;
  let head = await env.MY_BUCKET.head(r2FileKey);
  if (!head) {
    await buildAndStoreTenantCatalog(tenantId, env).catch(() => null);
    head = await env.MY_BUCKET.head(r2FileKey);
  }
  if (!head) {
    return new Response("[]", { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...getCorsHeaders(request) } });
  }
  // 🌙 تجديد يومي عند منتصف الليل (بتوقيت العراق) مرة واحدة بالخلفية
  const catBuiltAt = head.customMetadata && head.customMetadata.fullBuiltAt ? Date.parse(head.customMetadata.fullBuiltAt) : 0;
  if (env.LAZY_DAILY_REBUILD === "1" && isBuiltBeforeLastMidnight(catBuiltAt) && !catalogRebuilding.has(tenantId)) {
    catalogRebuilding.add(tenantId);
    ctx.waitUntil(buildAndStoreTenantCatalog(tenantId, env).catch(e => console.warn("daily catalog refresh failed:", e.message)).finally(() => catalogRebuilding.delete(tenantId)));
  }
  return await serveVersionedR2Json(request, env, ctx, r2FileKey, head);
}

// GET /api/storefront
async function routeStorefront(c) {
  const { request, env, ctx, tenantId } = c;
  if (!env.MY_BUCKET) return jsonResponse({ success: false, message: "R2 غير مربوط" }, 503, request);
  const key = `storefront_${tenantId}.json`;
  let head = await env.MY_BUCKET.head(key);
  if (!head) {
    await buildAndStoreStorefront(tenantId, env).catch(() => null);
    head = await env.MY_BUCKET.head(key);
  } else if (isBuiltBeforeLastMidnight(head.uploaded.getTime()) && !storefrontRebuilding.has(tenantId)) {
    storefrontRebuilding.add(tenantId);
    ctx.waitUntil(buildAndStoreStorefront(tenantId, env).catch(() => null).finally(() => storefrontRebuilding.delete(tenantId)));
  }
  if (!head) return jsonResponse({ success: false, message: "تعذر بناء لقطة المتجر" }, 502, request);
  return await serveVersionedR2Json(request, env, ctx, key, head);
}

// GET /api/master-catalog
async function routeMasterCatalog(c) {
  const { request, env, ctx, url } = c;
  if (!env.MY_BUCKET) {
    return new Response("[]", {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Cache-Status": "BYPASS",
        ...getCorsHeaders(request)
      }
    });
  }

  const MASTER_KEY = "master_catalog.json";
  let head = await env.MY_BUCKET.head(MASTER_KEY);
  if (!head) {
    await buildAndStoreMasterCatalog(env).catch(() => null);
    head = await env.MY_BUCKET.head(MASTER_KEY);
  }

  const etag = head ? head.httpEtag : '"empty"';
  const normalizeEtag = (s) => String(s || "").trim().replace(/^W\//, "");
  const baseHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "ETag": etag,
    "Cache-Control": "public, max-age=0, must-revalidate",
    ...getCorsHeaders(request)
  };

  const clientTags = (request.headers.get("If-None-Match") || "").split(",").map(normalizeEtag);
  if (clientTags.includes(normalizeEtag(etag))) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }

  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/__cache/master-catalog/${etag.replace(/[^A-Za-z0-9]/g, "")}`);

  const cached = await cache.match(cacheKey);
  if (cached) {
    return new Response(cached.body, { status: 200, headers: { ...baseHeaders, "X-Cache-Status": "HIT" } });
  }

  const r2Obj = await env.MY_BUCKET.get(MASTER_KEY);
  const catalogData = r2Obj ? await r2Obj.text() : "[]";

  ctx.waitUntil(cache.put(cacheKey, new Response(catalogData, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=604800"
    }
  })));

  return new Response(catalogData, { status: 200, headers: { ...baseHeaders, "X-Cache-Status": "MISS" } });
}

// GET /api/theme
async function routeTheme(c) {
  const { request, env, ctx, url, tenantId } = c;
  const cache = caches.default;
  const themeKeyUrl = new URL(url.toString());
  themeKeyUrl.searchParams.set("pharmacy", tenantId);
  const cacheKey = new Request(themeKeyUrl.toString());

  let response = await cache.match(cacheKey);
  if (response) {
    const newRes = new Response(response.body, response);
    newRes.headers.set("X-Cache-Status", "HIT");
    for (const [hk, hv] of Object.entries(getCorsHeaders(request))) newRes.headers.set(hk, hv);
    return newRes;
  }

  let themeData = null;
  if (env.MY_BUCKET) {
    const r2Key = `theme_${tenantId}.json`;
    const r2Obj = await env.MY_BUCKET.get(r2Key);
    if (r2Obj) {
      themeData = await r2Obj.text();
    } else {
      const built = await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
      if (built) themeData = JSON.stringify(built);
    }
  } else {
    const built = await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
    themeData = built ? JSON.stringify(built) : null;
  }

  if (!themeData) themeData = "{}";

  const themeHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=120",
    "X-Cache-Status": "MISS",
    ...getCorsHeaders(request)
  };

  response = new Response(themeData, { status: 200, headers: themeHeaders });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

// GET /api/images/* — يخدم صور R2 مباشرة
async function routeImage(c) {
  const { env, path } = c;
  let key = "";
  try { key = decodeURIComponent(path.replace("/api/images/", "")); } catch (e) { return new Response("Bad Request", { status: 400 }); }
  if (!env || !env.MY_BUCKET) return new Response("R2 Bucket not configured on Worker", { status: 500 });
  // 🔐 صور الصيدليات فقط (لا كتالوجات ولا نسخ احتياطية)
  if (!/^pharmacy_[^\/\\?#]+\.(jpg|png|webp)$/.test(key)) return new Response("Image Not Found", { status: 404 });
  try {
    const object = await env.MY_BUCKET.get(key);
    if (!object) return new Response("Image Not Found", { status: 404 });
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  } catch (e) {
    return new Response("Error fetching image: " + e.message, { status: 500 });
  }
}

// GET /api/manifest — Web App Manifest خاص بكل صيدلية
async function routeManifest(c) {
  const { request, env, tenantId } = c;
  let theme = null;
  if (env.MY_BUCKET) {
    try { const o = await env.MY_BUCKET.get(`theme_${tenantId}.json`); if (o) theme = JSON.parse(await o.text()); } catch (e) { /* نتابع */ }
  }
  if (!theme) theme = await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
  if (!theme) return jsonResponse({ success: false, message: "تعذر بناء manifest" }, 404, request);
  const name = String(theme.name || tenantId).slice(0, 45);
  const color = /^#[0-9A-Fa-f]{6}$/.test(theme.primaryColor || "") ? theme.primaryColor : "#E85D8A";
  const manifest = { name, short_name: name.slice(0, 12), display: "standalone", dir: "rtl", lang: "ar", theme_color: color, background_color: "#FFFFFF" };
  const origin = request.headers.get("Origin") || "";
  if (/^https:\/\/[a-z0-9.-]+$/i.test(origin)) { manifest.start_url = origin + "/"; manifest.scope = origin + "/"; }
  const logo = String(theme.logoUrl || "");
  if (/^https:\/\//.test(logo)) manifest.icons = [{ src: logo, sizes: "192x192 512x512", purpose: "any" }];
  return new Response(JSON.stringify(manifest), { status: 200, headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600", ...getCorsHeaders(request) } });
}

// ANY /api/health
async function routeHealth(c) {
  const { request: hReq, env: hEnv, url: hUrl, clientIP: hIP } = c;
  if (hUrl.searchParams.get("deep") === "1") {
    if (!memRateLimit(`hdeep:${hIP}`, 12, 60)) return jsonResponse({ status: "throttled" }, 429, hReq);
    const checks = { r2: hEnv.MY_BUCKET ? "ok" : "unbound", firestore: "ok" };
    try { if (hEnv.MY_BUCKET) await hEnv.MY_BUCKET.head("master_catalog.json"); } catch (e) { checks.r2 = "fail"; }
    try { if (!(await fetchFirestoreDoc(`pharmacies/${DEFAULT_TENANT_ID}`))) checks.firestore = "fail"; } catch (e) { checks.firestore = "fail"; }
    const bad = checks.r2 === "fail" || checks.firestore === "fail";
    return jsonResponse({ status: bad ? "degraded" : "healthy", checks, timestamp: new Date().toISOString() }, bad ? 503 : 200, hReq, { "Cache-Control": "no-store" });
  }
  return jsonResponse({ status: "healthy", timestamp: new Date().toISOString() }, 200, c.request);
}

// ANY /api/tenant/lookup-by-domain
async function routeTenantLookupByDomain(c) {
  const { request, url } = c;
  const hostname = (url.searchParams.get("hostname") || "").toLowerCase().trim();
  if (!hostname) return jsonResponse({ success: false, message: "الدومين مطلوب" }, 400, request);
  if (!/^[a-z0-9.-]{3,253}$/.test(hostname)) return jsonResponse({ success: false, message: "دومين غير صالح" }, 400, request);
  const hit = domainLookupCache.get(hostname);
  if (hit && hit.expires > Date.now()) {
    return hit.tenantId
      ? jsonResponse({ success: true, tenantId: hit.tenantId }, 200, request, { "Cache-Control": "public, max-age=300" })
      : jsonResponse({ success: false, message: "هذا الدومين غير مربوط بأي صيدلية" }, 404, request, { "Cache-Control": "public, max-age=300" });
  }
  const mapping = await fetchFirestoreDoc(`system/custom_domains/domains/${hostname}`);
  if (domainLookupCache.size > 2000) domainLookupCache.clear();
  domainLookupCache.set(hostname, { tenantId: mapping && mapping.tenantId ? String(mapping.tenantId) : null, expires: Date.now() + 10 * 60 * 1000 });
  if (!mapping || !mapping.tenantId) {
    return jsonResponse({ success: false, message: "هذا الدومين غير مربوط بأي صيدلية" }, 404, request, { "Cache-Control": "public, max-age=300" });
  }
  return jsonResponse({ success: true, tenantId: mapping.tenantId }, 200, request, { "Cache-Control": "public, max-age=300" });
}

// GET /api/domains/check-dns
async function routeDomainsCheckDns(c) {
  const { request, url } = c;
  const domain = (url.searchParams.get("domain") || "").toLowerCase().trim();
  if (!domain) return jsonResponse({ success: false, message: "اسم الدومين مطلوب" }, 400, request);

  try {
    const dohRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=CNAME`, {
      headers: { accept: "application/dns-json" }
    });
    const dohData = await dohRes.json();
    const cnameAnswers = (dohData.Answer || []).filter(a => a.type === 5).map(a => a.data);

    const aRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, {
      headers: { accept: "application/dns-json" }
    });
    const aData = await aRes.json();
    const aAnswers = (aData.Answer || []).filter(a => a.type === 1).map(a => a.data);

    const isAligned = cnameAnswers.some(x => x.includes("workers.dev") || x.includes("pages.dev")) || aAnswers.length > 0;

    return jsonResponse({
      success: true,
      domain,
      cnameRecords: cnameAnswers,
      aRecords: aAnswers,
      aligned: isAligned,
      message: isAligned
        ? "✅ تم رصد سجلات DNS، الدومين يبدو مرتبطاً بشكل صحيح."
        : "⚠️ لم يتم رصد أي سجل CNAME أو A صالح بعد. تأكد من إضافة السجلات وانتظر بضع دقائق لانتشار DNS."
    }, 200, request);
  } catch (dnsErr) {
    return jsonResponse({ success: false, message: "تعذر فحص DNS: " + dnsErr.message }, 500, request);
  }
}

// POST /api/upload
async function routeUpload(c) {
  const { request, env, ctx, url, clientIP, tenantId, pharmacy } = c;
  if (!env || !env.MY_BUCKET) {
    return jsonResponse({ success: false, message: "يرجى ربط حاوية R2 باسم MY_BUCKET في لوحة تحكم Cloudflare" }, 500, request);
  }

  // 🛡️ الرفع لمشرفي الصيدلية فقط
  const uploadAdmin = await authorizeTenantAdmin(request, env, tenantId, pharmacy, { allowCosmetics: true });
  if (!uploadAdmin) {
    return jsonResponse({ success: false, message: "⚠️ غير مصرح: رفع الصور متاح لمشرفي الصيدلية بعد تسجيل الدخول" }, 401, request);
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file) return jsonResponse({ success: false, message: "لم يتم تحديد أي ملف للرفع" }, 400, request);

    if (file.size > 5 * 1024 * 1024) {
      return jsonResponse({ success: false, message: "حجم الصورة كبير جداً، الحد الأقصى 5 ميجابايت" }, 400, request);
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return jsonResponse({ success: false, message: "صيغة الملف غير مدعومة. يسمح بـ WebP, PNG, JPG فقط" }, 400, request);
    }

    // 🛡️ نفحص أول بايتات الملف فعلياً ونحدد الامتداد بأنفسنا
    const fileBuffer = await file.arrayBuffer();
    const detected = detectImageType(new Uint8Array(fileBuffer.slice(0, 16)));
    if (!detected) {
      return jsonResponse({ success: false, message: "محتوى الملف ليس صورة صالحة (WebP, PNG, JPG)" }, 400, request);
    }
    const fileKey = `pharmacy_${tenantId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${detected.ext}`;

    await env.MY_BUCKET.put(fileKey, fileBuffer, {
      httpMetadata: { contentType: detected.mime }
    });

    const imageUrl = `${url.origin}/api/images/${encodeURIComponent(fileKey)}`;
    recordAuditLog(env, ctx, "رفع صورة لـ R2", `الملف: ${fileKey}`, SUPER_ADMIN_EMAIL, clientIP, tenantId);

    return jsonResponse({
      success: true,
      imageUrl: imageUrl,
      key: fileKey,
      message: "تم رفع الصورة وحفظها سحابياً بنجاح! 📸"
    }, 200, request);
  } catch (uploadErr) {
    return jsonResponse({ success: false, message: "فشل الرفع: " + uploadErr.message }, 500, request);
  }
}

// POST /api/coupons/validate
async function routeCouponsValidate(c) {
  const { request, clientIP, tenantId } = c;
  const body = await request.json();
  const rawCode = body.code || body.promoCode || "";
  const subtotal = Number(body.subtotal || 0);
  const cleanCode = String(rawCode).trim().toUpperCase();

  if (!cleanCode) return jsonResponse({ success: false, message: "يرجى كتابة كود الخصم" }, 400, request);

  if (!/^[^\/]{1,100}$/.test(cleanCode)) return jsonResponse({ success: false, message: "❌ كود الخصم غير صحيح" }, 404, request);
  if (!memRateLimit(`cpn:${clientIP}`, 30, 60)) return jsonResponse({ success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429, request);

  const serverCoupon = await fetchFirestoreDoc(`pharmacies/${tenantId}/coupons/${encodeURIComponent(cleanCode)}`);
  const ev = evaluateCoupon(serverCoupon, subtotal);
  if (!ev.ok) return jsonResponse({ success: false, message: ev.message }, ev.status, request);

  return jsonResponse({
    success: true,
    code: cleanCode,
    discountAmount: ev.discount,
    type: serverCoupon.type || "fixed",
    message: `🎉 تم تفعيل كود الخصم بنجاح! خصم ${ev.discount.toLocaleString()} د.ع`
  }, 200, request);
}

// POST /api/auth/phone-register
async function routeAuthPhoneRegister(c) {
  const { request, env, clientIP, tenantId } = c;
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    return jsonResponse({ success: false, message: "⚠️ هذه الميزة غير مفعّلة بعد على السيرفر." }, 501, request);
  }
  const body = await request.json();
  const name = String(body.name || "").trim();
  const phone = sanitizePhoneKey(body.phone || "");
  const pin = String(body.pin || "").trim();

  if (!name || phone.length < 8) return jsonResponse({ success: false, message: "يرجى إدخال اسم ورقم هاتف صحيحين" }, 400, request);
  // 🔐 الحسابات الجديدة: 6 أرقام (القديمة 4–5 أرقام تبقى تعمل بالدخول)
  if (!/^\d{6}$/.test(pin)) return jsonResponse({ success: false, message: "الرمز السري يجب أن يكون 6 أرقام" }, 400, request);

  // 🛡️ Turnstile قبل أي كتابة KV أو قراءة/كتابة Firestore
  if (!(await verifyTurnstile(env, body.cfToken, clientIP))) {
    return jsonResponse({ success: false, message: "⚠️ تعذر التحقق من أنكِ إنسان، حدّثي الصفحة وأعيدي المحاولة." }, 403, request);
  }

  if (!(await checkRateLimitKV(env, `phone-register:${clientIP}`, 10, 3600))) {
    return jsonResponse({ success: false, message: "⚠️ عدد كبير من محاولات إنشاء الحسابات، يرجى المحاولة لاحقاً." }, 429, request);
  }

  const custDocPath = `pharmacies/${tenantId}/customers/${phone}`;
  const existing = await firestoreAdminRequest("GET", custDocPath, env);
  if (existing) {
    return jsonResponse({ success: false, message: "⚠️ هذا الرقم مسجّل مسبقاً، يرجى تسجيل الدخول بدلاً من ذلك" }, 409, request);
  }

  if (env.REQUIRE_SECURITY === "1" && !env.PIN_PEPPER) {
    return jsonResponse({ success: false, message: "⚠️ إعداد السيرفر ناقص (PIN_PEPPER)، تواصلي مع الإدارة." }, 500, request);
  }
  const salt = generateSalt();
  const pinHash = await hashPinSecure(pin, salt, env);

  await firestoreAdminRequest("PATCH", custDocPath, env, toFirestoreFields({
    name, phone, pinHash, salt, createdAt: new Date()
  }));

  const uid = `phone_${tenantId}_${phone}`;
  const token = await createFirebaseCustomToken(uid, env, { name, phone });
  return jsonResponse({ success: true, token, name, phone }, 200, request);
}

// POST /api/auth/phone-login
async function routeAuthPhoneLogin(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    return jsonResponse({ success: false, message: "⚠️ هذه الميزة غير مفعّلة بعد على السيرفر." }, 501, request);
  }
  const body = await request.json();
  const phone = sanitizePhoneKey(body.phone || "");
  const pin = String(body.pin || "").trim();

  if (!phone || !pin) return jsonResponse({ success: false, message: "يرجى تعبئة رقم الهاتف والرمز السري" }, 400, request);

  // 🛡️ Turnstile قبل محدّد المعدل وقبل أي قراءة Firestore
  if (!(await verifyTurnstile(env, body.cfToken, clientIP))) {
    return jsonResponse({ success: false, message: "⚠️ تعذر التحقق من أنكِ إنسان، حدّثي الصفحة وأعيدي المحاولة." }, 403, request);
  }

  if (!(await checkRateLimitKV(env, `phone-login:${tenantId}:${phone}`, 5, 900))) {
    return jsonResponse({ success: false, message: "⚠️ محاولات كثيرة جداً، يرجى الانتظار 15 دقيقة والمحاولة مجدداً." }, 429, request);
  }

  // 🔒 قفل مؤقت بعد 10 محاولات فاشلة بالساعة لنفس الرقم (أو 30 من نفس الجهاز)
  const failKey = `phone-fail:${tenantId}:${phone}`;
  const failIpKey = `phone-fail-ip:${clientIP}`;
  if ((await peekRateLimitKV(env, failKey, 3600)) >= 10 || (await peekRateLimitKV(env, failIpKey, 3600)) >= 30) {
    return jsonResponse({ success: false, message: "⚠️ تم قفل المحاولات مؤقتاً لأسباب أمنية، حاولي بعد ساعة." }, 429, request);
  }
  const loginFailMessage = "❌ رقم الهاتف أو الرمز السري غير صحيح";

  const custDocPath = `pharmacies/${tenantId}/customers/${phone}`;
  const doc = await firestoreAdminRequest("GET", custDocPath, env);
  if (!doc || !doc.fields) {
    await hashPin(pin, "no-such-account-salt");
    await checkRateLimitKV(env, failKey, 10, 3600);
    await checkRateLimitKV(env, failIpKey, 30, 3600);
    return jsonResponse({ success: false, message: loginFailMessage }, 401, request);
  }

  const storedSalt = doc.fields.salt?.stringValue || "";
  const storedHash = doc.fields.pinHash?.stringValue || "";
  const isPeppered = storedHash.startsWith("h2:");
  if (isPeppered && !env.PIN_PEPPER) {
    return jsonResponse({ success: false, message: "⚠️ إعداد السيرفر ناقص (PIN_PEPPER)، تواصلي مع الإدارة." }, 500, request);
  }
  const attemptHash = isPeppered ? await hashPinSecure(pin, storedSalt, env) : await hashPin(pin, storedSalt);

  if (!safeEqualStrings(attemptHash, storedHash)) {
    await checkRateLimitKV(env, failKey, 10, 3600);
    await checkRateLimitKV(env, failIpKey, 30, 3600);
    return jsonResponse({ success: false, message: loginFailMessage }, 401, request);
  }

  // ترقية تلقائية للتجزئة المحمية عند أول دخول ناجح
  if (!isPeppered && env.PIN_PEPPER) {
    ctx.waitUntil(hashPinSecure(pin, storedSalt, env).then(h => firestorePatchFields(env, custDocPath, { pinHash: h }, ["pinHash"])).catch(() => {}));
  }

  const uid = `phone_${tenantId}_${phone}`;
  const name = doc.fields.name?.stringValue || "";
  const token = await createFirebaseCustomToken(uid, env, { name, phone });

  return jsonResponse({ success: true, token, name, phone }, 200, request);
}

// POST /api/orders
// يتحقق من بيانات الطلب ويطبّع حقول الزبون. يرجع Response عند الرفض، أو بيانات الزبون عند النجاح.
async function validateOrderInput(c, body) {
  const { request, env, clientIP, tenantId } = c;
  const { items } = body;

  if (body.website) return jsonResponse({ success: false, message: "طلب غير صالح" }, 400, request); // فخ للبوتات (honeypot)

  const customerName = String(body.customerName || "").trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || "").trim().replace(/[\s\-()]/g, "").slice(0, 20);
  const customerAddress = String(body.customerAddress || "").trim().slice(0, 500);

  if (!customerName || !customerPhone || !customerAddress || !Array.isArray(items) || !items.length) {
    return jsonResponse({ success: false, message: "بيانات الطلب غير مكتملة" }, 400, request);
  }
  if (customerName.length < 2 || customerAddress.length < 5) {
    return jsonResponse({ success: false, message: "يرجى كتابة الاسم والعنوان بشكل واضح" }, 400, request);
  }
  if (!/^\+?\d{8,15}$/.test(customerPhone)) {
    return jsonResponse({ success: false, message: "رقم الهاتف غير صالح" }, 400, request);
  }
  if (!(await checkRateLimitKV(env, `ordp:${tenantId}:${customerPhone}`, 5, 3600))) {
    return jsonResponse({ success: false, message: "⚠️ تم تجاوز عدد الطلبات المسموح لهذا الرقم، تواصلي مع الصيدلية." }, 429, request);
  }

  // 🛡️ Cloudflare Turnstile (اختياري)
  if (!(await verifyTurnstile(env, body.cfToken, clientIP))) {
    return jsonResponse({ success: false, message: "⚠️ تعذر التحقق من أنكِ إنسان، حدّثي الصفحة وأعيدي المحاولة." }, 403, request);
  }

  // هوية صاحب الطلب تؤخذ حصراً من توكن Firebase الموثّق بالسيرفر. الزائر بلا توكن = طلب ضيف (null).
  const orderAuthUser = await verifyAuthToken(request);
  const trustedUserId = orderAuthUser ? orderAuthUser.localId : null;

  // تحقق صارم من عناصر السلة: كمية صحيحة موجبة ومعرّف بلا شرطة مائلة وحد أقصى لعدد العناصر
  if (items.length > 60) {
    return jsonResponse({ success: false, message: "عدد عناصر السلة أكبر من المسموح" }, 400, request);
  }
  for (const it of items) {
    const qtyCheck = (it && it.quantity !== undefined && it.quantity !== null) ? Number(it.quantity) : 1;
    if (!it || typeof it !== "object" || it.id === undefined || it.id === null || !/^(?!\.{1,2}$)[^\/]{1,150}$/.test(String(it.id))) {
      return jsonResponse({ success: false, message: "بيانات أحد منتجات السلة غير صالحة" }, 400, request);
    }
    if (!Number.isInteger(qtyCheck) || qtyCheck < 1 || qtyCheck > 99) {
      return jsonResponse({ success: false, message: "كمية أحد المنتجات غير صالحة" }, 400, request);
    }
  }

  return { customerName, customerPhone, customerAddress, trustedUserId };
}

// يبني رسالة تيليجرام للطلب (كل نص من الزبون يُهرَّب لوضع Markdown) ويرسلها بالخلفية إن كان البوت مفعّلاً.
function notifyOrderTelegram(c, o) {
  const { env, ctx, tenantId, pharmacy } = c;
  const { orderId, customerName, customerPhone, customerAddress, deliveryMethod, locationUrl, verifiedItems, calculatedSubtotal, discount, appliedPromoCode, fee, verifiedGrandTotal, deliveryZone, lowStock, utmSource } = o;
  const zoneInfo = deliveryZone ? `🗺️ *المنطقة:* ${escapeTgMarkdown(deliveryZone)}\n` : "";
  const sourceInfo = utmSource ? `📈 *المصدر:* ${escapeTgMarkdown(utmSource)}\n` : "";
  const lowStockText = (lowStock && lowStock.length)
    ? `\n⚠️ *مخزون منخفض بعد هذا الطلب:*\n` + lowStock.slice(0, 10).map(x => `• ${escapeTgMarkdown(x.name)} (بقي ${x.left})`).join("\n")
    : "";
  const itemsListText = verifiedItems.map(it =>
    `• ${it.isBundle ? '🎁 [بكج] ' : ''}*${escapeTgMarkdown(it.name)}* (${it.unitPrice.toLocaleString()} د.ع × ${it.quantity}) = \`${it.lineTotal.toLocaleString()} د.ع\``
  ).join("\n");

  const teleConfig = pharmacy.telegramConfig || {};
  const botToken = teleConfig.botToken || env.DEFAULT_BOT_TOKEN;
  const chatId = teleConfig.chatId || env.DEFAULT_CHAT_ID;

  if (botToken && chatId && teleConfig.enabled !== false) {
    const safeLocationUrl = locationUrl ? safeUrlForTg(locationUrl) : "";
    const locationInfo = safeLocationUrl ? `📍 *رابط الموقع الجغرافي:* [Google Maps](${safeLocationUrl})\n` : '';
    const teleMsg = `🛍️ *طلب جديد وارد - ${escapeTgMarkdown(pharmacy.name || tenantId)}*\n` +
                    `━━━━━━━━━━━━━━━━━━━\n` +
                    `📋 *رقم الفاتورة:* \`#${cleanTgCode(orderId)}\`\n` +
                    `📅 *التاريخ:* ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}\n\n` +
                    `👤 *الاسم:* ${escapeTgMarkdown(customerName)}\n` +
                    `📞 *الهاتف:* \`${cleanTgCode(customerPhone)}\`\n` +
                    `📍 *العنوان:* ${escapeTgMarkdown(customerAddress)}\n` +
                    `${locationInfo}` + zoneInfo + sourceInfo +
                    `🛵 *نوع التوصيل:* ${deliveryMethod === "express" ? "سريع" : "عادي"}\n` +
                    (discount > 0 ? `🎟️ *الخصم:* -${discount.toLocaleString()} د.ع (${escapeTgMarkdown(appliedPromoCode)})\n` : "") +
                    `\n📦 *المنتجات المطلوبة:*\n${itemsListText}\n\n` +
                    `━━━━━━━━━━━━━━━━━━━\n` +
                    `💵 *المجموع الفرعي:* ${calculatedSubtotal.toLocaleString()} د.ع\n` +
                    `🚚 *أجرة التوصيل:* ${fee.toLocaleString()} د.ع\n` +
                    `💰 *المجموع الكلي المطلوب للدفع:* *${verifiedGrandTotal.toLocaleString()} د.ع*\n` +
                    `━━━━━━━━━━━━━━━━━━━` + lowStockText;

    ctx.waitUntil(
      sendTelegramMessage(botToken, chatId, teleMsg)
        .catch(err => console.error("Telegram Dispatch Error:", err))
    );
  }
}

// 🚚 حساب أجرة التوصيل: مناطق توصيل (pharmacy.deliveryZones) + توصيل مجاني فوق حد معيّن (pharmacy.freeDeliveryThreshold).
function computeDeliveryFee(pharmacy, deliveryMethod, deliveryZone, netSubtotal) {
  const stdFee = Number(pharmacy.deliveryFeeStandard || 4000);
  const expFee = Number(pharmacy.deliveryFeeExpress || 8000);
  const express = deliveryMethod === "express";
  const zones = Array.isArray(pharmacy.deliveryZones) ? pharmacy.deliveryZones.filter(z => z && z.name) : [];
  const threshold = Number(pharmacy.freeDeliveryThreshold || 0);
  if (!zones.length && !(threshold > 0)) return { fee: express ? expFee : stdFee, zoneName: null, free: false };

  const surcharge = Math.max(0, expFee - stdFee);
  let base = stdFee;
  let zoneName = null;
  if (zones.length) {
    const z = zones.find(x => String(x.name) === String(deliveryZone || ""));
    if (!z) return { error: "يرجى اختيار منطقة التوصيل" };
    base = Math.max(0, Number(z.fee) || 0);
    zoneName = String(z.name).slice(0, 80);
  }
  const free = threshold > 0 && netSubtotal >= threshold;
  return { fee: (free ? 0 : base) + (express ? surcharge : 0), zoneName, free };
}

async function routeOrders(c) {
  const { request, env, ctx, clientIP, tenantId, pharmacy } = c;
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    return jsonResponse({ success: false, message: "⚠️ توثيق الطلبات الآمن يتطلب إعداد FIREBASE_SERVICE_ACCOUNT على الووركر أولاً." }, 501, request);
  }

  // 🛡️ حدود صارمة ضد الإساءة بلا أي كتابة KV
  if (!memRateLimit(`ord:${clientIP}`, 6, 60) || !(await checkRateLimitKV(env, `ordh:${clientIP}`, 20, 3600))) {
    return jsonResponse({ success: false, message: "⚠️ طلبات كثيرة من نفس الجهاز، يرجى المحاولة بعد قليل." }, 429, request);
  }

  const body = await request.json();
  const { deliveryMethod, items, promoCode, locationUrl } = body;
  const input = await validateOrderInput(c, body);
  if (input instanceof Response) return input;
  const { customerName, customerPhone, customerAddress, trustedUserId } = input;

  const prefix = (pharmacy.name || tenantId).substring(0, 4).toUpperCase();
  const orderId = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;

  // 📈 مصدر الزيارة (UTM): نصوص قصيرة منظَّفة فقط
  const utmIn = (body.utm && typeof body.utm === "object") ? body.utm : {};
  const cleanUtm = (v) => { const t = String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60); return t || null; };
  const utmSource = cleanUtm(utmIn.s), utmMedium = cleanUtm(utmIn.m), utmCampaign = cleanUtm(utmIn.c);

  try {
    const txId = await firestoreBeginTransaction(env);

    const directProductIds = [...new Set(items.filter(it => !it.isBundle && it.id).map(it => String(it.id)))];
    const bundleIds = [...new Set(items.filter(it => it.isBundle && it.id).map(it => String(it.id).replace('bundle_', '')))];

    const promoClean = promoCode ? String(promoCode).trim().toUpperCase() : "";
    const promoValid = !!promoClean && /^[^\/]{1,100}$/.test(promoClean);
    const couponPath = promoValid ? `pharmacies/${tenantId}/coupons/${promoClean}` : null;

    const readPaths = [
      ...directProductIds.map(id => `pharmacies/${tenantId}/products/${id}`),
      ...bundleIds.map(id => `pharmacies/${tenantId}/bundles/${id}`),
      ...(couponPath ? [couponPath] : [])
    ];
    const readMap = await firestoreBatchGet(env, readPaths, txId);

    const bundleComponentIdsSet = new Set();
    for (const bId of bundleIds) {
      const bData = readMap[`pharmacies/${tenantId}/bundles/${bId}`];
      if (bData && Array.isArray(bData.productIds)) {
        bData.productIds.forEach(pid => bundleComponentIdsSet.add(String(pid)));
      }
    }
    const bundleComponentIds = [...bundleComponentIdsSet].filter(id => !directProductIds.includes(id));
    if (bundleComponentIds.length) {
      const compMap = await firestoreBatchGet(env, bundleComponentIds.map(id => `pharmacies/${tenantId}/products/${id}`), txId);
      Object.assign(readMap, compMap);
    }

    const stockDeductions = {};
    let calculatedSubtotal = 0;
    const verifiedItems = [];

    for (const it of items) {
      const isBundle = !!it.isBundle;
      const qty = (it.quantity !== undefined && it.quantity !== null) ? Number(it.quantity) : 1;

      if (!isBundle) {
        const pData = readMap[`pharmacies/${tenantId}/products/${it.id}`];
        if (!pData) {
          return jsonResponse({ success: false, message: `⚠️ المنتج (${it.name || it.id}) لم يعد متوفراً.` }, 409, request);
        }
        const unitPrice = Number(pData.price || 0);
        if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > ABSOLUTE_MAX_UNIT_PRICE) {
          return jsonResponse({ success: false, message: `⚠️ سعر المنتج (${pData.name || it.id}) غير صالح، تواصلي مع الصيدلية.` }, 409, request);
        }
        const currentStock = pData.stockQuantity !== undefined ? Number(pData.stockQuantity) : 999999;
        const alreadyReserved = stockDeductions[it.id] || 0;
        if (currentStock < (alreadyReserved + qty)) {
          return jsonResponse({ success: false, message: `⚠️ عذراً، الكمية المتوفرة من (${pData.name}) هي ${currentStock} فقط.` }, 409, request);
        }
        stockDeductions[it.id] = alreadyReserved + qty;
        const lineTotal = unitPrice * qty;
        calculatedSubtotal += lineTotal;
        verifiedItems.push({
          id: it.id,
          name: pData.name || it.name || 'منتج',
          unitPrice,
          unitCostPrice: pData.costPrice !== undefined ? Number(pData.costPrice) : null,
          quantity: qty,
          lineTotal,
          isBundle: false
        });
      } else {
        const cleanBundleId = String(it.id).replace('bundle_', '');
        const bData = readMap[`pharmacies/${tenantId}/bundles/${cleanBundleId}`];
        if (!bData) {
          return jsonResponse({ success: false, message: `⚠️ البكج (${it.name || it.id}) لم يعد متوفراً.` }, 409, request);
        }
        const unitPrice = Number(bData.price || 0);
        // 🛡️ (v7.5.1) فحص سعر البكج كما يُفحص سعر المنتج
        if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > ABSOLUTE_MAX_UNIT_PRICE) {
          return jsonResponse({ success: false, message: "⚠️ سعر البكج غير صالح، تواصلي مع الصيدلية." }, 409, request);
        }
        const compIds = Array.isArray(bData.productIds) ? bData.productIds.map(String) : [];
        for (const pid of compIds) {
          const pData = readMap[`pharmacies/${tenantId}/products/${pid}`];
          const currentStock = pData && pData.stockQuantity !== undefined ? Number(pData.stockQuantity) : 999999;
          const alreadyReserved = stockDeductions[pid] || 0;
          if (currentStock < (alreadyReserved + qty)) {
            return jsonResponse({ success: false, message: `⚠️ عذراً، أحد منتجات البكج (${bData.title || 'بكج'}) غير متوفر بالكمية الكافية.` }, 409, request);
          }
          stockDeductions[pid] = alreadyReserved + qty;
        }
        const lineTotal = unitPrice * qty;
        calculatedSubtotal += lineTotal;
        verifiedItems.push({
          id: it.id,
          name: bData.title || it.name || 'بكج',
          unitPrice,
          unitCostPrice: null,
          quantity: qty,
          lineTotal,
          isBundle: true
        });
      }
    }

    // الكوبون يُقيَّم بنفس شروط مسار التحقق. كوبون غير صالح = بلا خصم.
    let discount = 0;
    let appliedPromoCode = null;
    let couponUsageWrite = null;
    if (couponPath) {
      const couponData = readMap[couponPath];
      const ev = evaluateCoupon(couponData, calculatedSubtotal);
      if (ev.ok && ev.discount > 0) {
        discount = ev.discount;
        appliedPromoCode = promoClean;
        couponUsageWrite = {
          update: {
            name: docFullName(couponPath),
            fields: toFirestoreFields({ usedCount: Number(couponData.usedCount || 0) + 1 })
          },
          updateMask: { fieldPaths: ["usedCount"] },
          currentDocument: { exists: true }
        };
      }
    }

    const feeInfo = computeDeliveryFee(pharmacy, deliveryMethod, body.deliveryZone, Math.max(0, calculatedSubtotal - discount));
    if (feeInfo.error) return jsonResponse({ success: false, message: feeInfo.error }, 400, request);
    const fee = feeInfo.fee;
    const verifiedGrandTotal = Math.max(0, calculatedSubtotal - discount) + fee;
    const orderDate = new Date().toLocaleDateString('ar-IQ', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    const writes = [];
    writes.push({
      update: {
        name: docFullName(`pharmacies/${tenantId}/orders/${orderId}`),
        fields: toFirestoreFields({
          id: orderId,
          pharmacyId: tenantId,
          userId: trustedUserId,
          date: orderDate,
          name: customerName,
          phone: customerPhone,
          address: customerAddress,
          deliveryMethod: deliveryMethod || 'standard',
          deliveryZone: feeInfo.zoneName,
          freeDelivery: feeInfo.free ? true : null,
          utmSource, utmMedium, utmCampaign,
          items: verifiedItems,
          subtotal: calculatedSubtotal,
          deliveryFee: fee,
          discountAmount: discount,
          promoCode: appliedPromoCode,
          total: verifiedGrandTotal,
          status: 'قيد المعالجة والتجهيز 🚚',
          createdAt: new Date()
        })
      },
      currentDocument: { exists: false }
    });

    for (const [pid, qtyToDeduct] of Object.entries(stockDeductions)) {
      const pData = readMap[`pharmacies/${tenantId}/products/${pid}`];
      const currentStock = pData && pData.stockQuantity !== undefined ? Number(pData.stockQuantity) : 999999;
      const currentOrderCount = pData && pData.orderCount !== undefined ? Number(pData.orderCount) : 0;
      const newStock = Math.max(0, currentStock - qtyToDeduct);
      writes.push({
        update: {
          name: docFullName(`pharmacies/${tenantId}/products/${pid}`),
          fields: toFirestoreFields({ stockQuantity: newStock, inStock: newStock > 0, orderCount: currentOrderCount + qtyToDeduct })
        },
        updateMask: { fieldPaths: ["stockQuantity", "inStock", "orderCount"] },
        currentDocument: { exists: true }
      });
    }

    if (couponUsageWrite) writes.push(couponUsageWrite);
    await firestoreCommitTransaction(env, writes, txId);

    // مخزون كتالوج R2 يتحدث فوراً بعد كل طلب
    const stockPatch = {};
    const lowThreshold = pharmacy.lowStockThreshold === undefined ? 5 : (Number(pharmacy.lowStockThreshold) || 0);
    const lowStock = [];
    for (const [pid, qtyToDeduct] of Object.entries(stockDeductions)) {
      const pd = readMap[`pharmacies/${tenantId}/products/${pid}`];
      const cur = pd && pd.stockQuantity !== undefined ? Number(pd.stockQuantity) : 999999;
      if (cur === 999999) continue; // منتج بلا تتبع مخزون
      const ns = Math.max(0, cur - qtyToDeduct);
      if (lowThreshold > 0 && ns <= lowThreshold) lowStock.push({ name: (pd && pd.name) || pid, left: ns });
      stockPatch[pid] = { stockQuantity: ns, inStock: ns > 0, orderCount: (pd && pd.orderCount !== undefined ? Number(pd.orderCount) : 0) + qtyToDeduct };
    }
    ctx.waitUntil(patchCatalogStockInR2(env, tenantId, stockPatch).catch(e => console.warn("R2 stock patch failed:", e.message)));

    notifyOrderTelegram(c, { orderId, customerName, customerPhone, customerAddress, deliveryMethod, locationUrl, verifiedItems, calculatedSubtotal, discount, appliedPromoCode, fee, verifiedGrandTotal, deliveryZone: feeInfo.zoneName, lowStock, utmSource });

    return jsonResponse({
      success: true,
      orderId,
      tenantId,
      verifiedTotal: verifiedGrandTotal,
      verifiedItems,
      order: {
        id: orderId, date: orderDate, name: customerName, phone: customerPhone, address: customerAddress,
        deliveryMethod: deliveryMethod || 'standard', deliveryZone: feeInfo.zoneName, items: verifiedItems, subtotal: calculatedSubtotal,
        deliveryFee: fee, discountAmount: discount, promoCode: appliedPromoCode, total: verifiedGrandTotal,
        status: 'قيد المعالجة والتجهيز 🚚'
      },
      message: "تم توثيق الطلب وتثبيته بأمان تام"
    }, 200, request);

  } catch (err) {
    console.error("Secure Order Transaction Error:", err);
    alertOwner(env, ctx, `فشل تثبيت طلب (${tenantId}): ${err.message}`);
    return jsonResponse({ success: false, message: "⚠️ تعذر إتمام الطلب: " + err.message }, 500, request);
  }
}

// POST /api/stock-alerts — الزبون يطلب إشعاراً عند عودة منتج نفد
async function routeStockAlertSubscribe(c) {
  const { request, env, clientIP, tenantId } = c;
  if (!env.FIREBASE_SERVICE_ACCOUNT) return jsonResponse({ success: false, message: "الميزة غير مفعّلة على السيرفر" }, 501, request);
  if (!memRateLimit(`sa:${clientIP}`, 10, 3600) || !memRateLimit(`sat:${tenantId}`, 300, 3600)) return jsonResponse({ success: false, message: "محاولات كثيرة، حاولي لاحقاً" }, 429, request);
  const body = await request.json();
  const productId = String(body.productId || "");
  const phone = sanitizePhoneKey(body.phone || "");
  if (!/^[^\/]{1,150}$/.test(productId) || productId === "." || productId === "..") return jsonResponse({ success: false, message: "منتج غير صالح" }, 400, request);
  if (!/^\d{8,15}$/.test(phone)) return jsonResponse({ success: false, message: "رقم الهاتف غير صالح" }, 400, request);
  if (!(await verifyTurnstile(env, body.cfToken, clientIP))) {
    return jsonResponse({ success: false, message: "⚠️ تعذر التحقق من أنكِ إنسان، حدّثي الصفحة وأعيدي المحاولة." }, 403, request);
  }
  const prod = await fetchFirestoreDoc(`pharmacies/${tenantId}/products/${encodeURIComponent(productId)}`);
  if (!prod) return jsonResponse({ success: false, message: "المنتج غير موجود" }, 404, request);
  const docId = `${productId}__${phone}`;
  await firestoreAdminRequest("PATCH", `pharmacies/${tenantId}/stock_alerts/${encodeURIComponent(docId)}`, env, toFirestoreFields({
    productId, productName: String(prod.name || "").slice(0, 200), phone, createdAt: new Date()
  }));
  return jsonResponse({ success: true, message: "✅ سنبلغ الصيدلية لتتواصل معكِ عند توفر المنتج" }, 200, request);
}

// 🔔 عند عودة منتج للمخزون: يُرسل لمالك الصيدلية أرقام المنتظرين مع روابط واتساب، ثم تُحذف الطلبات.
async function notifyBackInStock(env, tenantId, pharmacy, productId, productName) {
  const docs = await firestoreRunQuery(env, `pharmacies/${tenantId}`, {
    from: [{ collectionId: "stock_alerts" }],
    where: { fieldFilter: { field: { fieldPath: "productId" }, op: "EQUAL", value: { stringValue: String(productId) } } },
    limit: 50
  });
  if (!docs.length) return 0;
  const phones = [...new Set(docs.map(d => parseFirestoreDocument(d.fields).phone).filter(Boolean))];
  const tele = (pharmacy && pharmacy.telegramConfig) || {};
  const bot = tele.botToken || env.DEFAULT_BOT_TOKEN;
  const chat = tele.chatId || env.DEFAULT_CHAT_ID;
  if (bot && chat && tele.enabled !== false) {
    const lines = phones.map(ph => `• \`${cleanTgCode(ph)}\` [واتساب](https://wa.me/${toIntlPhone(ph)})`).join("\n");
    await sendTelegramMessage(bot, chat, `🔔 *توفّر المنتج:* ${escapeTgMarkdown(productName || productId)}\nزبائن طلبوا إشعاراً (${phones.length}):\n${lines}`);
  }
  await firestoreCommitPlain(env, docs.map(d => ({ delete: d.name })));
  return docs.length;
}

// POST /api/orders/cancel
async function routeOrdersCancel(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  if (!env.FIREBASE_SERVICE_ACCOUNT) return jsonResponse({ success: false, message: "الميزة غير مفعّلة على السيرفر" }, 501, request);
  if (!memRateLimit(`cancel:${clientIP}`, 10, 60)) return jsonResponse({ success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429, request);
  const user = await verifyAuthToken(request);
  if (!user) return jsonResponse({ success: false, message: "⚠️ سجّلي الدخول لإلغاء الطلب" }, 401, request);
  const body = await request.json();
  const orderId = String(body.orderId || "");
  if (!/^[^\/]{3,60}$/.test(orderId)) return jsonResponse({ success: false, message: "رقم الطلب غير صالح" }, 400, request);
  try {
    const result = await cancelOrderAndRestoreStock(env, tenantId, orderId, { requireUserId: user.localId, customerOnly: true, newStatus: "طلب ملغي من قبل الزبون ❌" });
    if (!result.ok) return jsonResponse({ success: false, message: result.message }, result.code || 400, request);
    if (result.stockPatch) ctx.waitUntil(patchCatalogStockInR2(env, tenantId, result.stockPatch).catch(() => {}));
    return jsonResponse({ success: true, already: !!result.already, message: result.message }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر إلغاء الطلب: " + err.message }, 500, request);
  }
}


// ================= 🎛️ نظام التصميم (Design): حفظ تصميم الصيدلية =================
// ⚠️ هذا المقطع مولَّد آلياً من look-registry.js بالأمر: node gen-worker-design.cjs worker.js — لا يُعدَّل يدوياً.
// المصدر الوحيد للقيم هو look-registry.js. الحفظ هنا فقط (قواعد Firestore تمنع المالك من كتابة look/homeBlocks/copy مباشرة):
// قيم من قوائم مسموحة وألوان HEX ونصوص قصيرة منقّاة وروابط https بدومينات مسموحة فقط. لا CSS ولا HTML ولا روابط عشوائية.
const DESIGN_LOOK_ALLOWED = {
  "header": [
    "classic",
    "bar",
    "pill",
    "minimal"
  ],
  "announce": [
    "soft",
    "solid",
    "dark",
    "hidden"
  ],
  "hero_layout": [
    "split",
    "overlay",
    "stack",
    "textonly"
  ],
  "hero_bg": [
    "soft",
    "brand",
    "paper"
  ],
  "hero_align": [
    "start",
    "center"
  ],
  "hero_text": [
    "auto",
    "light",
    "dark"
  ],
  "hero_overlay": [
    "none",
    "soft",
    "dark",
    "brand"
  ],
  "hero_title_size": [
    "s",
    "m",
    "l",
    "xl"
  ],
  "hero_cta": [
    "fill",
    "outline",
    "text",
    "hidden"
  ],
  "hero_dots": [
    "dots",
    "line",
    "hidden"
  ],
  "hero_size": [
    "compact",
    "standard",
    "tall",
    "immersive"
  ],
  "hero_image": [
    "fade",
    "full",
    "circle"
  ],
  "hero_frame": [
    "card",
    "edge"
  ],
  "cats_home": [
    "circle",
    "tile",
    "photo",
    "pastel",
    "hidden"
  ],
  "card": [
    "shop",
    "soft",
    "outline",
    "row",
    "tint",
    "plain",
    "catalog",
    "float"
  ],
  "add_btn": [
    "cart",
    "bag",
    "plus",
    "text",
    "wide"
  ],
  "thumb_ratio": [
    "square",
    "portrait",
    "wide"
  ],
  "thumb_fit": [
    "contain",
    "cover"
  ],
  "thumb_tone": [
    "tint",
    "white",
    "clear"
  ],
  "badge": [
    "pill",
    "tag",
    "round"
  ],
  "radius": [
    "sharp",
    "soft",
    "round",
    "pill"
  ],
  "btn_shape": [
    "pill",
    "rounded",
    "square"
  ],
  "btn_fill": [
    "gradient",
    "solid",
    "outline"
  ],
  "nav": [
    "bubble",
    "dock",
    "flat",
    "glass",
    "solid",
    "fab",
    "minimal",
    "floating",
    "pill",
    "neumorph",
    "gradient",
    "outline",
    "topline",
    "curved",
    "notch",
    "pin-light",
    "pin-dark",
    "pin-color"
  ],
  "title": [
    "line",
    "center",
    "bold"
  ],
  "trust": [
    "cards",
    "flat",
    "hidden"
  ],
  "pdp": [
    "classic",
    "split",
    "sheet",
    "minimal"
  ],
  "font_body": [
    "cairo",
    "tajawal",
    "naskh",
    "changa",
    "baloo",
    "elmessiri",
    "lemonada",
    "almarai",
    "plex",
    "readex",
    "kufi"
  ],
  "font_head": [
    "same",
    "amiri",
    "markazi",
    "reem",
    "lalezar",
    "elmessiri",
    "arefruqaa",
    "rakkas",
    "changa",
    "baloo",
    "kufi"
  ],
  "font_size": [
    "s",
    "m",
    "l"
  ],
  "header_brand": [
    "text",
    "tile",
    "tile-lg",
    "logo"
  ],
  "header_tabs": [
    "off",
    "on"
  ],
  "header_logo": [
    "s",
    "m",
    "l"
  ],
  "header_sticky": [
    "off",
    "on"
  ],
  "search_style": [
    "bar",
    "flat",
    "compact"
  ],
  "card_meta": [
    "hidden",
    "shown"
  ],
  "card_align": [
    "start",
    "center"
  ],
  "card_shadow": [
    "auto",
    "none",
    "lift",
    "glow"
  ],
  "price_style": [
    "bold",
    "accent",
    "pill"
  ],
  "grid_mobile": [
    "two",
    "three",
    "one"
  ],
  "grid_wide": [
    "auto",
    "four",
    "five"
  ],
  "card_desc": [
    "shown",
    "hidden"
  ],
  "card_oldprice": [
    "shown",
    "hidden"
  ],
  "card_stock": [
    "shown",
    "hidden"
  ],
  "card_wish": [
    "shown",
    "hidden"
  ],
  "pd_layout": [
    "stack",
    "split",
    "immersive",
    "compact"
  ],
  "pd_info": [
    "stack",
    "tabs",
    "accordion"
  ],
  "pd_sticky_buy": [
    "off",
    "on"
  ],
  "pd_trust": [
    "on",
    "off"
  ],
  "pd_share": [
    "on",
    "off"
  ],
  "similar_style": [
    "grid",
    "slider",
    "hidden"
  ],
  "cart_free_bar": [
    "on",
    "off"
  ],
  "welcome": [
    "on",
    "off"
  ],
  "bg_deco": [
    "none",
    "waves",
    "dots",
    "leaves"
  ],
  "icons": [
    "line",
    "bold",
    "duo"
  ],
  "digits": [
    "latin",
    "arabic"
  ],
  "font_weight": [
    "regular",
    "medium",
    "semibold"
  ],
  "leading": [
    "normal",
    "relaxed"
  ],
  "density": [
    "normal",
    "comfy",
    "compact"
  ],
  "container": [
    "normal",
    "narrow",
    "wide"
  ],
  "loader": [
    "pulse",
    "ring",
    "bar",
    "dots",
    "reveal",
    "curtain",
    "none"
  ],
  "motion": [
    "full",
    "subtle",
    "off"
  ]
};
const DESIGN_COLOR_KEYS = ["primaryColor", "pageBgColor", "cardColor", "secondaryColor", "textColor"];
const DESIGN_COLOR_REQUIRED = new Set(["primaryColor"]); // لا يُمسح الأساسي؛ البقية اختيارية (تلقائي = فارغ)
const DESIGN_MAX_BODY_CHARS = 60000;

var SOCIAL_HOSTS = { instagram: ['instagram.com'], facebook: ['facebook.com', 'fb.com'], tiktok: ['tiktok.com'], youtube: ['youtube.com', 'youtu.be'], snapchat: ['snapchat.com'], whatsapp: ['wa.me'], telegram: ['t.me'] };
var FOOTER_LINKS = ['categories', 'bundles', 'offers', 'orders', 'account', 'cart'];
var BLOCK_DEFS = {
  'hero':         { label: 'البنر الرئيسي', styles: [], fields: [] },
  'trust':        { label: 'شريط المميزات', styles: [], fields: ['items'] },
  'categories':   { label: 'شريط الأقسام', styles: [], fields: ['title'] },
  'promo-cards':  { label: 'بطاقتا العروض والبكجات', styles: [], fields: [] },
  'brands':       { label: 'الماركات', styles: [], fields: ['title', 'subtitle'] },
  'best-sellers': { label: 'المنتجات المتوفرة / الأكثر مبيعاً', styles: ['grid', 'slider', 'list', 'compact', 'bento', 'masonry', 'showcase'], fields: ['title', 'subtitle', 'colsM', 'colsD', 'gap', 'ratio'] },
  'new-arrivals': { label: 'وصل حديثاً', styles: ['grid', 'slider', 'list', 'compact', 'bento', 'masonry', 'showcase'], fields: ['title', 'subtitle', 'colsM', 'colsD', 'gap', 'ratio'] },
  'offers':       { label: 'العروض مع عدّاد تنازلي', styles: ['grid', 'slider', 'list', 'compact', 'bento', 'masonry', 'showcase'], fields: ['title', 'subtitle', 'endAt', 'colsM', 'colsD', 'gap', 'ratio'] },
  'bundles':      { label: 'البكجات', styles: ['grid', 'slider'], fields: ['title', 'subtitle'] },
  'story':        { label: 'قصة الصيدلية', styles: ['side', 'center'], fields: ['title', 'text', 'image'] },
  'contact':      { label: 'دعوة للتواصل', styles: ['card', 'bar'], fields: ['title', 'subtitle'] },
  'footer':       { label: 'التذييل', styles: ['simple', 'columns'], fields: ['text', 'links', 'social'] }
};
var DEFAULT_BLOCKS = [
  { id: 'hero', on: true }, { id: 'trust', on: true }, { id: 'categories', on: true }, { id: 'promo-cards', on: true },
  { id: 'brands', on: true }, { id: 'best-sellers', on: true },
  { id: 'new-arrivals', on: false }, { id: 'offers', on: false }, { id: 'bundles', on: false },
  { id: 'story', on: false }, { id: 'contact', on: false }, { id: 'footer', on: false }
];
var TRUST_DEFAULT = [ { t: 'منتجات أصلية', s: 'مضمونة 100%' }, { t: 'توصيل سريع', s: 'لباب بيتك' }, { t: 'استشارة مجانية', s: 'مع الصيدلي' }, { t: 'عناية بتفاصيلك', s: 'اختيار موثوق' } ];
var LIMITS = { blocks: 12, title: 40, subtitle: 80, text: 400, itemT: 24, itemS: 30, items: 4, links: 6, copy: 60, copyKeys: 40, imageUrl: 300 };

// نصوص قابلة للتحرير. d = الافتراضي (مؤنث). n/m = صيغة المخاطبة المحايدة/المذكرة عند اختلافها.
var COPY_DEFS = {
  brands_title:   { label: 'عنوان الماركات', d: 'أشهر الماركات' },
  products_title: { label: 'عنوان المنتجات', d: 'المنتجات المتوفرة' },
  newarr_title:   { label: 'عنوان «وصل حديثاً»', d: 'وصل حديثاً' },
  offers_title:   { label: 'عنوان العروض', d: 'عروض لفترة محدودة' },
  bundles_title:  { label: 'عنوان البكجات', d: 'بكجات التوفير' },
  see_all:        { label: 'رابط «عرض الكل»', d: 'عرض الكل ›' },
  promo_b_title:  { label: 'بطاقة البكجات: العنوان', d: 'بكجات مميزة' },
  promo_b_sub:    { label: 'بطاقة البكجات: الوصف', d: 'توفير أكثر.. عناية أكمل' },
  promo_b_btn:    { label: 'بطاقة البكجات: الزر', d: 'اكتشف البكجات ←', n: 'اكتشف البكجات ←', m: 'اكتشف البكجات ←' },
  promo_o_title:  { label: 'بطاقة العروض: العنوان', d: 'عروض خاصة' },
  promo_o_sub:    { label: 'بطاقة العروض: الوصف', d: 'على أفضل المنتجات' },
  promo_o_btn:    { label: 'بطاقة العروض: الزر', d: 'تسوق الآن ←' },
  add_to_cart:    { label: 'زر الإضافة بصفحة المنتج', d: 'أضف إلى السلة' },
  contact_btn:    { label: 'زر التواصل', d: 'تواصلي معنا', n: 'تواصل معنا', m: 'تواصل معنا' },
  search_ph:      { label: 'نص حقل البحث', d: 'إبحث عن منتج، ماركة أو قسم...' },
  cart_title:     { label: 'عنوان السلة', d: 'سلة المشتريات' },
  tagline:        { label: 'العبارة تحت اسم المتجر (للشكل ذي المستطيل)', d: '' }
};
var VOICES = ['f', 'n', 'm'];

// ---------- أدوات تنقية (نقية بلا اعتماد خارجي: تُنسخ كما هي إلى الووركر) ----------
function dsText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f<>`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}
function dsHttpsHost(url, hosts) {
  if (typeof url !== 'string' || url.length > 300) return '';
  var m = /^https:\/\/([a-z0-9.-]+)(\/[A-Za-z0-9._~:\/?#@!$&()*+,;=%-]*)?$/i.exec(url.trim());
  if (!m) return '';
  var h = m[1].toLowerCase().replace(/^www\./, '');
  for (var i = 0; i < hosts.length; i++) { if (h === hosts[i] || h.slice(-(hosts[i].length + 1)) === '.' + hosts[i]) return url.trim(); }
  return '';
}
function dsImageUrl(url) {
  if (typeof url !== 'string' || url.length > 300) return '';
  return /^https:\/\/[a-z0-9.-]+\/api\/images\/pharmacy_[A-Za-z0-9_.%-]+\.(jpg|png|webp)$/i.test(url.trim()) ? url.trim() : '';
}
function dsIso(v) {
  if (typeof v !== 'string') return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v.trim());
  if (!m) return '';
  var mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  var hh = m[4] === undefined ? 23 : +m[4], mm = m[5] === undefined ? 59 : +m[5];
  if (hh > 23 || mm > 59) return '';
  return m[1] + '-' + m[2] + '-' + m[3] + 'T' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
}
function dsDate(v) { var x = dsIso(v); return x ? x.slice(0, 10) : ''; }

function normalizeOneBlock(b) {
  var defs = BLOCK_DEFS, L = LIMITS;
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !defs.hasOwnProperty(b.id)) return null;
  var def = defs[b.id], f = def.fields, o = { id: b.id, on: !(b.on === false || b.on === 'false') };
  if (def.styles.length) o.style = def.styles.indexOf(b.style) !== -1 ? b.style : def.styles[0];
  if (f.indexOf('title') !== -1) o.title = dsText(b.title, L.title);
  if (f.indexOf('subtitle') !== -1) o.subtitle = dsText(b.subtitle, L.subtitle);
  if (f.indexOf('text') !== -1) o.text = dsText(b.text, L.text);
  if (f.indexOf('image') !== -1) o.image = dsImageUrl(b.image);
  if (f.indexOf('endAt') !== -1) o.endAt = dsIso(b.endAt);
  // عرض المنتجات لكل قسم: '0'/'auto' = يتبع الإعداد العام (توافق خلفي كامل مع المتاجر المنشورة)
  if (f.indexOf('colsM') !== -1) o.colsM = ['1', '2', '3'].indexOf(String(b.colsM)) !== -1 ? String(b.colsM) : '0';
  if (f.indexOf('colsD') !== -1) o.colsD = ['2', '3', '4', '5', '6'].indexOf(String(b.colsD)) !== -1 ? String(b.colsD) : '0';
  if (f.indexOf('gap') !== -1) o.gap = ['s', 'm', 'l'].indexOf(b.gap) !== -1 ? b.gap : 'auto';
  if (f.indexOf('ratio') !== -1) o.ratio = ['square', 'portrait', 'wide'].indexOf(b.ratio) !== -1 ? b.ratio : 'auto';
  if (f.indexOf('items') !== -1) {
    var items = [];
    (Array.isArray(b.items) ? b.items.slice(0, L.items) : []).forEach(function (it) {
      if (it && typeof it === 'object') items.push({ t: dsText(it.t, L.itemT), s: dsText(it.s, L.itemS) });
    });
    while (items.length < L.items) items.push({ t: '', s: '' });
    o.items = items.map(function (it, i) { return it.t ? it : { t: TRUST_DEFAULT[i].t, s: TRUST_DEFAULT[i].s }; });
  }
  if (f.indexOf('links') !== -1) {
    var links = [], ls = {};
    (Array.isArray(b.links) ? b.links : []).forEach(function (k) { if (FOOTER_LINKS.indexOf(k) !== -1 && !ls[k] && links.length < L.links) { ls[k] = 1; links.push(k); } });
    o.links = links;
  }
  if (f.indexOf('social') !== -1) {
    var soc = {}, src = (b.social && typeof b.social === 'object') ? b.social : {};
    Object.keys(SOCIAL_HOSTS).forEach(function (k) { var u = dsHttpsHost(src[k], SOCIAL_HOSTS[k]); if (u) soc[k] = u; });
    o.social = soc;
  }
  return o;
}
function normalizeHomeBlocks(raw) {
  var out = [], seen = {};
  (Array.isArray(raw) ? raw.slice(0, LIMITS.blocks) : []).forEach(function (b) {
    var o = normalizeOneBlock(b);
    if (o && !seen[o.id]) { seen[o.id] = 1; out.push(o); }
  });
  // أي كتلة معروفة غير مذكورة تُضاف بقيمتها الافتراضية بنهاية القائمة (تبقى القائمة كاملة دوماً)
  DEFAULT_BLOCKS.forEach(function (d) {
    if (!seen[d.id]) { seen[d.id] = 1; out.push(normalizeOneBlock({ id: d.id, on: d.on })); }
  });
  return out.slice(0, LIMITS.blocks);
}
function defaultHomeBlocks() { return normalizeHomeBlocks(DEFAULT_BLOCKS.map(function (d) { return { id: d.id, on: d.on }; })); }

function normalizeCopy(raw) {
  var out = {}, src = (raw && typeof raw === 'object') ? raw : {}, n = 0;
  Object.keys(COPY_DEFS).forEach(function (k) {
    if (n >= LIMITS.copyKeys) return;
    var v = dsText(src[k], LIMITS.copy);
    if (v) { out[k] = v; n++; }
  });
  var voice = VOICES.indexOf(src.voice) !== -1 ? src.voice : 'f';
  out.voice = voice;
  return out;
}
function copyText(copy, key) {
  var def = COPY_DEFS[key]; if (!def) return '';
  var c = copy || {};
  if (c[key]) return c[key];
  var v = c.voice === 'n' ? (def.n || def.d) : (c.voice === 'm' ? (def.m || def.d) : def.d);
  return v;
}


// ================= نظام بناء منطقة التعريف (Hero Builder): تكوينات مستقلة + عناصر قابلة للإضافة والترتيب =================
// كل القيم من قوائم مسموحة أو ألوان HEX أو نصوص قصيرة منقّاة أو صور رفعتها الصيدلية نفسها. لا HTML ولا CSS ولا روابط عشوائية.
var HERO_MODES = ['classic', 'overlay', 'split', 'brand', 'editorial', 'cards', 'slides', 'minimal'];
var HERO_ENUM = {
  fit: ['cover', 'contain'], ratio: ['wide', 'square', 'portrait', 'tall'], pos: ['start', 'center', 'end'], side: ['start', 'end'],
  size: ['compact', 'standard', 'tall', 'immersive'], radius: ['sharp', 'soft', 'round', 'pill'], overlay: ['none', 'soft', 'dark', 'brand'],
  gap: ['s', 'm', 'l'], shadow: ['none', 'soft', 'lift'], card: ['on', 'off'], elsize: ['s', 'm', 'l', 'xl'], stage: ['s', 'm', 'l']
};
var HERO_EL_TYPES = ['logo', 'title', 'subtitle', 'text', 'button', 'badge', 'icon', 'divider', 'spacer', 'image'];
var HERO_GO = ['listing', 'offers', 'bundles', 'categories', 'new', 'none'];
var HERO_ICONS = ['✦', '❀', '✿', '❋', '♡', '★', '☘', '☾', '✚', '✔', '❖', '✧'];
var HERO_EL_MAX = { title: 80, subtitle: 100, text: 280, button: 24, badge: 30 };
var HERO_LIMITS = { els: 12, slides: 6, cards: 5 };

function heroEnum(v, key, def) { var a = HERO_ENUM[key]; return (typeof v === 'string' && a.indexOf(v) !== -1) ? v : def; }
function heroHex(v) { return (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v)) ? v.toUpperCase() : ''; }
function heroGo(v) { return HERO_GO.indexOf(v) !== -1 ? v : 'listing'; }

function normalizeHeroEl(e) {
  if (!e || typeof e !== 'object' || HERO_EL_TYPES.indexOf(e.t) === -1) return null;
  var o = { t: e.t };
  if (HERO_EL_MAX[e.t]) o.x = dsText(e.x, HERO_EL_MAX[e.t]);
  if (e.t === 'icon') o.x = HERO_ICONS.indexOf(e.x) !== -1 ? e.x : HERO_ICONS[0];
  if (e.t === 'logo' || e.t === 'image') o.u = dsImageUrl(e.u);
  o.s = heroEnum(e.s, 'elsize', 'm');
  o.a = (e.a === 'start' || e.a === 'center' || e.a === 'end') ? e.a : '';
  o.c = heroHex(e.c);
  o.v = (e.v === 'm' || e.v === 'd') ? e.v : 'b';
  o.sp = heroEnum(e.sp, 'gap', 'm');
  if (e.t === 'button') { o.go = heroGo(e.go); o.st = ['fill', 'outline', 'text'].indexOf(e.st) !== -1 ? e.st : 'fill'; }
  if (e.t === 'badge') o.st = ['soft', 'solid', 'outline'].indexOf(e.st) !== -1 ? e.st : 'soft';
  if (e.t === 'divider') o.st = ['line', 'dots', 'leaf', 'vline'].indexOf(e.st) !== -1 ? e.st : 'line';
  return o;
}
function normalizeHeroSlide(c) {
  if (!c || typeof c !== 'object') return null;
  return { img: dsImageUrl(c.img), t: dsText(c.t, 60), x: dsText(c.x, 160), b: dsText(c.b, 24), go: heroGo(c.go), bg: heroHex(c.bg), ink: heroHex(c.ink), logo: c.logo === true };
}
function normalizeHeroCard(c) {
  if (!c || typeof c !== 'object') return null;
  return { img: dsImageUrl(c.img), t: dsText(c.t, 40), x: dsText(c.x, 100), b: dsText(c.b, 24), go: heroGo(c.go), bg: heroHex(c.bg), big: c.big === true };
}
function heroList(raw, fn, max) {
  if (!Array.isArray(raw)) return null;
  var out = [];
  raw.slice(0, max).forEach(function (x) { var o = fn(x); if (o) out.push(o); });
  return out;
}
// يرجع null إن لم يُرسَل تصميم؛ وإلا كائناً كاملاً دائماً (القيم الناقصة تأخذ الافتراضي). els/slides/cards = null تعني «استخدمي الافتراضي».
function normalizeHeroDesign(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  var o = { mode: HERO_MODES.indexOf(raw.mode) !== -1 ? raw.mode : 'classic' };
  o.bg = heroHex(raw.bg); o.bg2 = heroHex(raw.bg2); o.ink = heroHex(raw.ink); o.accent = heroHex(raw.accent);
  o.img = dsImageUrl(raw.img); o.img2 = dsImageUrl(raw.img2); o.img3 = dsImageUrl(raw.img3);
  o.fit = heroEnum(raw.fit, 'fit', 'cover'); o.ratio = heroEnum(raw.ratio, 'ratio', 'wide');
  o.pos = heroEnum(raw.pos, 'pos', 'start'); o.side = heroEnum(raw.side, 'side', 'start');
  o.size = heroEnum(raw.size, 'size', 'standard'); o.radius = heroEnum(raw.radius, 'radius', 'round');
  o.overlay = heroEnum(raw.overlay, 'overlay', 'soft');
  var ovl = parseInt(raw.ovl, 10); o.ovl = (isFinite(ovl) && ovl >= 0 && ovl <= 80) ? ovl : 35;
  o.gap = heroEnum(raw.gap, 'gap', 'm'); o.shadow = heroEnum(raw.shadow, 'shadow', 'soft'); o.card = heroEnum(raw.card, 'card', 'on');
  o.stage = heroEnum(raw.stage, 'stage', 'm');
  o.els = heroList(raw.els, normalizeHeroEl, HERO_LIMITS.els);
  o.slides = heroList(raw.slides, normalizeHeroSlide, HERO_LIMITS.slides);
  o.cards = heroList(raw.cards, normalizeHeroCard, HERO_LIMITS.cards);
  return o;
}
// العناصر الافتراضية لكل تكوين (نقطة بداية فقط: الأدمن يضيف ويحذف ويعيد الترتيب كما يشاء). x فارغ = يُؤخذ نص المتجر الحالي.
function heroDefaultEls(mode) {
  var E = function (t, extra) { return normalizeHeroEl(Object.assign({ t: t }, extra || {})); };
  switch (mode) {
    case 'overlay': return [E('title', { s: 'xl' }), E('subtitle'), E('button')];
    case 'split': return [E('badge', { x: 'عناية تستحقينها' }), E('title', { s: 'l' }), E('text'), E('button')];
    case 'brand': return [E('logo', { s: 'xl', a: 'center' }), E('badge', { x: 'عناية تستحقينها', a: 'start' }), E('title', { s: 'xl', x: 'عنايتكِ تبدأ من *اسم المتجر*' }), E('text'), E('button')];
    case 'editorial': return [E('badge', { x: 'مختارات الموسم' }), E('title', { s: 'xl' }), E('divider', { st: 'vline' }), E('text'), E('button', { st: 'outline' })];
    case 'minimal': return [E('logo', { s: 's', a: 'center' }), E('title', { s: 'l', a: 'center' }), E('text', { a: 'center' }), E('button', { a: 'center' })];
    case 'cards': case 'slides': return [];
    default: return [E('title'), E('subtitle'), E('button')];
  }
}


// ---- مخطط التصميم v2 (مولَّد من design-schema.js) ----
function createDesignSchema(U) {
  'use strict';
  var VERSION = 2;
  var DEVICES = ['desktop', 'tablet', 'mobile'];
  var CASCADE = { desktop: [], tablet: ['tablet'], mobile: ['tablet', 'mobile'] };
  var LIMITS = { pages: 30, sectionsPerPage: 40, children: 30, depth: 3, nodes: 600, parts: 40, partNodes: 60, presets: 8, cards: 24,
    cardComps: 16, name: 40, title: 60, text: 600, label: 40, chars: 200000, ids: 24, goLen: 300, partsChars: 60000 };

  var ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  var SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var SYSTEM_PAGES = ['home', 'products', 'categories', 'brands', 'bundles', 'offers', 'wishlist', 'cart', 'checkout', 'orders', 'account', 'product'];
  var RESERVED_SLUGS = SYSTEM_PAGES.concat(['admin', 'api', 'assets', 'static', 'search', 'login', 'p']);
  var ROUTES = ['home', 'products', 'categories', 'brands', 'bundles', 'offers', 'wishlist', 'cart', 'checkout', 'orders', 'account'];

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function fontIds() {
    var a = (U.allowed && U.allowed.font_body || []).concat(U.allowed && U.allowed.font_head || []), seen = {}, out = [];
    a.forEach(function (f) { if (f !== 'same' && !seen[f]) { seen[f] = 1; out.push(f); } });
    return out;
  }

  // ---------- الهوية العامة: Design Tokens (مسطّحة بمفاتيح منقّطة) ----------
  function E(list, def) { return { t: 'enum', v: list, def: def }; }
  function H(def) { return { t: 'hex', def: def }; }
  var TOKEN_DEFS = {
    'color.primary': H('#B76E79'), 'color.secondary': H('#F3E8EA'), 'color.accent': H('#D4A373'),
    'color.bg': H('#FFFFFF'), 'color.surface': H('#FFFFFF'), 'color.text': H('#1F2937'), 'color.muted': H('#6B7280'), 'color.border': H('#E5E7EB'),
    'font.head': { t: 'font', def: 'cairo' }, 'font.body': { t: 'font', def: 'cairo' },
    'type.scale': E(['s', 'm', 'l'], 'm'), 'type.weight': E(['regular', 'medium', 'semibold', 'bold'], 'medium'),
    'shape.radius': E(['none', 'sm', 'md', 'lg', 'pill'], 'md'), 'shape.shadow': E(['none', 'soft', 'lift'], 'soft'), 'shape.border': E(['none', 'thin', 'bold'], 'thin'),
    'space.density': E(['compact', 'cozy', 'airy'], 'cozy'), 'space.container': E(['narrow', 'normal', 'wide', 'full'], 'normal'),
    'img.ratio': E(['1:1', '4:5', '3:4', '16:9'], '1:1'), 'img.fit': E(['cover', 'contain'], 'cover'),
    'btn.style': E(['solid', 'outline', 'soft', 'ghost'], 'solid'), 'btn.shape': E(['square', 'rounded', 'pill'], 'rounded'),
    'icon.style': E(['line', 'bold', 'duo'], 'line'), 'motion.level': E(['off', 'subtle', 'normal'], 'subtle')
  };

  // ---------- خصائص النمط المشتركة بين كل المستويات (كلها تقبل تجاوزاً حسب الجهاز) ----------
  var STYLE_PROPS = {
    bg: H(), fg: H(), padY: E(['0', 's', 'm', 'l', 'xl']), padX: E(['0', 's', 'm', 'l', 'xl']), gap: E(['s', 'm', 'l']),
    align: E(['start', 'center', 'end']), width: E(['narrow', 'normal', 'wide', 'full']), radius: E(['none', 'sm', 'md', 'lg', 'pill']),
    shadow: E(['none', 'soft', 'lift']), fontSize: E(['s', 'm', 'l', 'xl']), hidden: { t: 'bool' }
  };
  Object.keys(STYLE_PROPS).forEach(function (k) { STYLE_PROPS[k].rs = true; });
  // خصائص تُورَّث افتراضياً من الهوية العامة (غيرها بلا قيمة افتراضية من الهوية: bg شفاف، padding بلا..)
  var STYLE_INHERIT = { fg: 'color.text', radius: 'shape.radius', shadow: 'shape.shadow', width: 'space.container', fontSize: 'type.scale' };
  function pick(keys, extra) {
    var o = {};
    keys.forEach(function (k) { o[k] = STYLE_PROPS[k]; });
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }
  function TX(max) { return { t: 'text', max: max }; }
  function RS(def) { var o = {}; Object.keys(def).forEach(function (k) { o[k] = def[k]; }); o.rs = true; return o; }
  var SORTS = ['default', 'newest', 'price-asc', 'price-desc', 'discount'];
  var BIND_SOURCES = ['all', 'bestsellers', 'new', 'offers', 'bundles', 'brand', 'category', 'selected', 'related', 'search'];

  // ---------- عناصر (Components) ----------
  var COMPONENTS = {
    heading: { label: 'عنوان', props: pick(['align', 'fontSize', 'fg', 'padY', 'hidden'], { text: TX(120), level: E(['1', '2', '3']) }) },
    text: { label: 'نص', props: pick(['align', 'fontSize', 'fg', 'padY', 'hidden'], { text: { t: 'mtext', max: 600 } }) },
    image: { label: 'صورة', props: pick(['radius', 'align', 'width', 'hidden'], { src: { t: 'image' }, alt: TX(120), go: { t: 'go' },
      ratio: RS(E(['1:1', '4:5', '3:4', '16:9', '21:9'])), fit: E(['cover', 'contain']) }) },
    button: { label: 'زر', inherit: { bg: 'color.primary' }, props: pick(['align', 'bg', 'fg', 'radius', 'hidden'], { label: TX(40), go: { t: 'go' }, style: E(['solid', 'outline', 'soft', 'ghost']), shape: E(['square', 'rounded', 'pill']) }) },
    spacer: { label: 'مسافة', props: { h: RS(E(['xs', 's', 'm', 'l', 'xl'])), hidden: STYLE_PROPS.hidden } },
    divider: { label: 'فاصل', props: pick(['fg', 'hidden']) },
    'product-grid': { label: 'شبكة منتجات', props: pick(['gap', 'hidden'], { bind: { t: 'bind' }, card: { t: 'cardref' }, cols: RS({ t: 'int', min: 1, max: 6 }) }) }
  };

  // ---------- أقسام (Sections) ----------
  var SECTIONS = {
    block: { label: 'كتلة قديمة (محتواها من homeBlocks)', props: { block: { t: 'block' }, hidden: STYLE_PROPS.hidden } },
    collection: { label: 'مجموعة منتجات', props: pick(['bg', 'fg', 'padY', 'padX', 'gap', 'width', 'align', 'radius', 'hidden'], {
      title: TX(40), subtitle: TX(80), bind: { t: 'bind' }, card: { t: 'cardref' }, layout: E(['grid', 'slider', 'list']), cols: RS({ t: 'int', min: 1, max: 6 }) }) },
    content: { label: 'محتوى حر', children: true, props: pick(['bg', 'fg', 'padY', 'padX', 'gap', 'width', 'align', 'radius', 'shadow', 'hidden'], {
      layout: RS(E(['stack', 'row', 'grid', 'split'])), cols: RS({ t: 'int', min: 1, max: 4 }) }) }
  };

  var ICONS = ['truck', 'shield', 'refresh', 'headset', 'leaf', 'star', 'gift', 'heart', 'clock', 'percent', 'pill', 'drop'];
  function IT(max, fields) { return { t: 'items', max: max, fields: fields }; }
  SECTIONS.announcement = { label: 'شريط إعلان', props: pick(['bg', 'fg', 'align', 'padY', 'hidden'], { text: TX(120), go: { t: 'go' } }) };
  SECTIONS.banner = { label: 'بانر ترويجي', props: pick(['bg', 'fg', 'align', 'padY', 'radius', 'width', 'hidden'], { title: TX(80), text: TX(160), btn: TX(30), go: { t: 'go' }, img: { t: 'image' }, variant: E(['split', 'overlay']) }) };
  SECTIONS.benefits = { label: 'شريط مزايا', props: pick(['bg', 'fg', 'align', 'padY', 'width', 'hidden'], { items: IT(6, { icon: E(ICONS), title: TX(30), text: TX(70) }), style: E(['plain', 'boxed', 'divided']) }) };
  SECTIONS.tiles = { label: 'بلاطات / تصنيفات', props: pick(['bg', 'fg', 'padY', 'width', 'gap', 'hidden'], { title: TX(40), items: IT(10, { title: TX(30), text: TX(60), img: { t: 'image' }, go: { t: 'go' }, btn: TX(20) }),
    variant: E(['circles', 'cards', 'overlay', 'pastel']), cols: RS({ t: 'int', min: 1, max: 6 }) }) };
  SECTIONS.testimonials = { label: 'آراء العملاء', props: pick(['bg', 'fg', 'padY', 'width', 'hidden'], { title: TX(40), items: IT(8, { name: TX(30), role: TX(30), text: TX(180), rating: { t: 'int', min: 1, max: 5 } }), style: E(['cards', 'plain']) }) };
  SECTIONS.gallery = { label: 'معرض صور', props: pick(['bg', 'padY', 'width', 'gap', 'hidden'], { title: TX(40), items: IT(12, { img: { t: 'image' }, alt: TX(80), go: { t: 'go' } }), variant: E(['strip', 'mosaic']), cols: RS({ t: 'int', min: 1, max: 6 }) }) };

  // ---------- بطاقة المنتج ----------
  // تصاميم بطاقة المنتج: كل واحد ببنية HTML/CSS مختلفة فعلياً (design-cards.js يرسمها). تصميم جديد = إضافته هنا + مُصيِّره في design-cards.js (اختبار يفرض التطابق).
  var CARD_LAYOUTS = {
    classic: { label: 'الحالي (من القالب)', comps: ['wishlist', 'discount', 'badge', 'image', 'brand', 'name', 'desc', 'price', 'oldPrice', 'addToCart'] },
    'minimal-lux': { label: 'فخامة بسيطة', comps: ['image', 'badge', 'wishlist', 'name', 'brand', 'price', 'oldPrice', 'addToCart'] },
    'editorial-row': { label: 'تحريري (مجلة)', comps: ['image', 'badge', 'brand', 'name', 'desc', 'price', 'oldPrice', 'addToCart'] },
    'modern-shop': { label: 'متجر عصري', comps: ['image', 'badge', 'wishlist', 'brand', 'name', 'rating', 'price', 'oldPrice', 'addToCart'] },
    'compact-slider': { label: 'مدمجة للشريط', comps: ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'brand', 'name', 'rating', 'price', 'oldPrice'] },
    'horizontal-list': { label: 'قائمة أفقية', comps: ['image', 'name', 'brand', 'size', 'discount', 'price', 'oldPrice', 'addToCart', 'wishlist'] },
    floating: { label: 'عناصر عائمة', comps: ['image', 'discount', 'rating', 'addToCart', 'name', 'price', 'oldPrice'] },
    'promo-banner': { label: 'بانر ترويجي', comps: ['image', 'badge', 'name', 'desc', 'oldPrice', 'price', 'discount', 'addToCart'] },
    'grid-lines': { label: 'شبكة خطوط', comps: ['image', 'wishlist', 'name', 'price', 'oldPrice', 'addToCart'] },
    asymmetric: { label: 'غير متماثل', comps: ['image', 'name', 'brand', 'price', 'oldPrice', 'wishlist'] },
    'boutique-center': { label: 'بوتيك مركزي', comps: ['image', 'wishlist', 'name', 'price', 'oldPrice', 'desc', 'addToCart'] },
    'bento-feature': { label: 'بينتو (بطاقة مميزة)', comps: ['image', 'badge', 'wishlist', 'name', 'price', 'oldPrice', 'addToCart'] },
    'glass-layered': { label: 'زجاجي متراكب', comps: ['image', 'badge', 'wishlist', 'brand', 'name', 'price', 'oldPrice', 'addToCart'] },
    'bordered-action': { label: 'مربع بحد وزر مقسوم', comps: ['image', 'name', 'price', 'oldPrice', 'wishlist', 'addToCart'] },
    'panel-footer': { label: 'لوحة سفلية بأيقونات', comps: ['image', 'badge', 'discount', 'brand', 'name', 'price', 'oldPrice', 'wishlist', 'addToCart'] },
    'image-actions': { label: 'أيقونات جانبية على الصورة', comps: ['image', 'discount', 'wishlist', 'addToCart', 'brand', 'rating', 'name', 'price', 'oldPrice'] },
    'fade-tag': { label: 'صورة متلاشية بشارة', comps: ['image', 'badge', 'wishlist', 'name', 'price', 'oldPrice'] }
  };
  // أدوار عرض المنتجات بالمتجر (كل دور يأخذ تصميم بطاقة مستقلاً): تقابل شبكات المتجر الفعلية
  var CARD_ROLES = ['best-sellers', 'new-arrivals', 'offers', 'related', 'listing', 'search', 'wishlist'];
  var CARD_COMPONENTS = {
    image: { label: 'الصورة', props: { ratio: E(['1:1', '4:5', '3:4', '16:9']), fit: E(['cover', 'contain']), radius: STYLE_PROPS.radius } },
    badge: { label: 'شارة العرض', props: { style: E(['pill', 'tag', 'round']) } },
    name: { label: 'الاسم', props: { lines: E(['1', '2', '3']), fontSize: STYLE_PROPS.fontSize, align: STYLE_PROPS.align } },
    brand: { label: 'الماركة', props: { fontSize: STYLE_PROPS.fontSize, align: STYLE_PROPS.align } },
    desc: { label: 'الوصف المختصر', props: { lines: E(['1', '2', '3']) } },
    price: { label: 'السعر', props: { fontSize: STYLE_PROPS.fontSize, style: E(['bold', 'accent', 'pill']) } },
    oldPrice: { label: 'السعر السابق', props: {} },
    discount: { label: 'نسبة الخصم', props: { style: E(['pill', 'tag', 'round']) } },
    stock: { label: 'حالة التوفر', props: {} },
    size: { label: 'الحجم/السعة', props: {} },
    rating: { label: 'التقييم', props: {} },
    addToCart: { label: 'زر الإضافة للسلة', props: { style: E(['cart', 'bag', 'plus', 'text', 'wide', 'link', 'outline', 'flat']), label: TX(20) } },
    wishlist: { label: 'المفضلة', props: {} }
  };
  var DEFAULT_CARD_COMPS = ['image', 'badge', 'name', 'brand', 'price', 'oldPrice', 'discount', 'stock', 'addToCart', 'wishlist'];
  var CARD_PROPS = pick(['bg', 'fg', 'radius', 'shadow', 'padX', 'padY', 'align'], { accent: H(), hover: E(['none', 'lift', 'zoom', 'reveal']) });
  var PAGE_PROPS = pick(['bg', 'fg', 'width', 'padY', 'fontSize']);

  // ---------- تنظيف القيم ----------
  function cleanGo(v) {
    if (typeof v !== 'string' || !v || v.length > LIMITS.goLen) return undefined;
    if (ROUTES.indexOf(v) !== -1) return v;
    if (/^(page|product):[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
    if (/^(cat|brand):[\p{L}\p{N}_ .-]{1,64}$/u.test(v)) return v;
    if (/^tel:\+?[0-9]{6,15}$/.test(v)) return v;
    if (/^https:\/\/[^\s\/?#@\\]+(?:[\/?#][^\s<>"'`\\]*)?$/.test(v)) return v;
    return undefined;
  }
  function cleanIdList(v) {
    if (!Array.isArray(v)) return [];
    var out = [];
    v.forEach(function (x) { if (typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x) && out.indexOf(x) === -1 && out.length < LIMITS.ids) out.push(x); });
    return out;
  }
  function cleanBinding(v) {
    if (!isObj(v) || BIND_SOURCES.indexOf(v.src) === -1) return undefined;
    var b = { src: v.src, sort: SORTS.indexOf(v.sort) !== -1 ? v.sort : 'default' };
    var n = Math.round(Number(v.limit));
    b.limit = isFinite(n) ? Math.min(48, Math.max(1, n)) : 12;
    if (v.src === 'brand' || v.src === 'category') {
      if (typeof v.ref !== 'string' || !/^[\p{L}\p{N}_ .-]{1,64}$/u.test(v.ref)) return undefined;
      b.ref = v.ref;
    }
    if (v.src === 'selected') { b.ids = cleanIdList(v.ids); if (!b.ids.length) return undefined; }
    return b;
  }
  function cleanVal(def, v, ctx) {
    switch (def.t) {
      case 'enum': return (typeof v === 'string' && def.v.indexOf(v) !== -1) ? v : undefined;
      case 'hex': return (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v)) ? v.toUpperCase() : undefined;
      case 'int': {
        if (typeof v === 'boolean' || v === null || v === '' || v === undefined) return undefined;
        var n = Number(v); if (!isFinite(n)) return undefined;
        return Math.min(def.max, Math.max(def.min, Math.round(n)));
      }
      case 'bool': return typeof v === 'boolean' ? v : undefined;
      case 'text': return typeof v === 'string' ? U.text(v, def.max || LIMITS.text) : undefined;
      case 'mtext': { // نص متعدد الأسطر: كل سطر يُنقّى على حدة (حد 12 سطراً)
        if (typeof v !== 'string') return undefined;
        var lines = v.split(/\r?\n/).slice(0, 12).map(function (l) { return U.text(l, def.max || LIMITS.text); });
        while (lines.length && !lines[lines.length - 1]) lines.pop();
        return lines.join('\n').slice(0, def.max || LIMITS.text);
      }
      case 'image': { if (typeof v !== 'string') return undefined; var u = U.imageUrl(v); return u ? u : undefined; }
      case 'go': return cleanGo(v);
      case 'bind': return cleanBinding(v);
      case 'font': return fontIds().indexOf(v) !== -1 ? v : undefined;
      case 'items': { // قائمة عناصر: كل عنصر يحمل الحقول المعلنة فقط وبنفس التحقق، بحد أقصى للعدد
        if (!Array.isArray(v)) return undefined;
        var items = [];
        v.slice(0, def.max || 12).forEach(function (it) {
          if (!isObj(it)) return; var o = {};
          Object.keys(def.fields).forEach(function (k) {
            if (!has(it, k)) return; var x = cleanVal(def.fields[k], it[k], ctx);
            if (x !== undefined && !(def.fields[k].t === 'text' && x === '')) o[k] = x;
          });
          if (Object.keys(o).length) items.push(o);
        });
        return items;
      }
      case 'cardref': return (ctx && ctx.cardIds && has(ctx.cardIds, v)) ? v : undefined;
      case 'block': return (ctx && ctx.blockIds && ctx.blockIds.indexOf(v) !== -1) ? v : undefined;
    }
    return undefined;
  }
  function cleanProps(defs, raw, ctx, path, responsiveOnly) {
    var out = {};
    if (!isObj(raw)) return out;
    Object.keys(raw).forEach(function (k) {
      var def = has(defs, k) ? defs[k] : null;
      if (!def || (responsiveOnly && !def.rs)) { ctx.issues.push({ path: path + '.' + k, code: 'unknown_prop' }); return; }
      var v = cleanVal(def, raw[k], ctx);
      if (v === undefined) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' }); else out[k] = v;
    });
    return out;
  }
  function cleanResponsive(defs, raw, ctx, path) {
    var out = {};
    if (!isObj(raw)) return out;
    ['tablet', 'mobile'].forEach(function (d) {
      if (!isObj(raw[d])) return;
      var o = cleanProps(defs, raw[d], ctx, path + '.' + d, true);
      if (Object.keys(o).length) out[d] = o;
    });
    return out;
  }
  function uniqueId(ctx, id, prefix) {
    var base = (typeof id === 'string' && ID_RE.test(id)) ? id : (prefix + '-' + (++ctx.seq));
    var cand = base, k = 1;
    while (has(ctx.ids, cand)) { k++; cand = base.slice(0, 28) + '-' + k; }
    ctx.ids[cand] = 1;
    return cand;
  }

  // ---------- العقد (أقسام وعناصر) ----------
  function normalizeNode(raw, ctx, path, depth, kinds) {
    if (!isObj(raw)) return null;
    var type = raw.t, sdef = has(SECTIONS, type) ? SECTIONS[type] : null, cdef = has(COMPONENTS, type) ? COMPONENTS[type] : null;
    var def = sdef || cdef, kind = sdef ? 'section' : 'component';
    if (!def) { ctx.issues.push({ path: path, code: 'unknown_type' }); return null; }
    if (kinds && kinds.indexOf(kind) === -1) { ctx.issues.push({ path: path, code: 'bad_kind' }); return null; }
    if (ctx.nodes >= (ctx.maxNodes || LIMITS.nodes)) { ctx.issues.push({ path: path, code: 'limit_nodes' }); return null; }
    ctx.nodes++;
    var node = { id: uniqueId(ctx, raw.id, type), t: type };
    if (typeof raw.name === 'string' && raw.name) node.name = U.text(raw.name, LIMITS.name);
    node.p = cleanProps(def.props, raw.p, ctx, path + '.p', false);
    var r = cleanResponsive(def.props, raw.r, ctx, path + '.r');
    if (Object.keys(r).length) node.r = r;
    if (raw.off === true) node.off = true;
    if (raw.locked === true) node.locked = true;
    if (def.children) {
      var kids = [];
      if (Array.isArray(raw.c)) {
        if (depth >= LIMITS.depth) { if (raw.c.length) ctx.issues.push({ path: path + '.c', code: 'limit_depth' }); }
        else raw.c.forEach(function (c, i) {
          if (kids.length >= LIMITS.children) { if (i === LIMITS.children) ctx.issues.push({ path: path + '.c', code: 'limit_children' }); return; }
          var n = normalizeNode(c, ctx, path + '.c[' + i + ']', depth + 1, null);
          if (n) kids.push(n);
        });
      }
      node.c = kids;
    }
    return node;
  }

  // ---------- البطاقة ----------
  function normalizeCard(raw, ctx, path) {
    if (!isObj(raw)) return null;
    var id = uniqueId(ctx, raw.id, 'card');
    var layout = (typeof raw.layout === 'string' && has(CARD_LAYOUTS, raw.layout)) ? raw.layout : 'classic';
    if (raw.layout !== undefined && layout !== raw.layout) ctx.issues.push({ path: path + '.layout', code: 'invalid_value' });
    var comps = [], seen = {};
    (Array.isArray(raw.comps) ? raw.comps : []).forEach(function (c, i) {
      if (!isObj(c) || !has(CARD_COMPONENTS, c.c) || seen[c.c]) { ctx.issues.push({ path: path + '.comps[' + i + ']', code: 'unknown_type' }); return; }
      if (comps.length >= LIMITS.cardComps) return;
      seen[c.c] = 1;
      comps.push({ c: c.c, on: c.on !== false, p: cleanProps(CARD_COMPONENTS[c.c].props, c.p, ctx, path + '.comps[' + i + '].p', false) });
    });
    if (!comps.length) comps = CARD_LAYOUTS[layout].comps.map(function (c) { return { c: c, on: true, p: {} }; });
    var card = { id: id, name: U.text(typeof raw.name === 'string' ? raw.name : '', LIMITS.name) || 'تصميم', layout: layout, comps: comps,
      p: cleanProps(CARD_PROPS, raw.p, ctx, path + '.p', false) };
    var r = cleanResponsive(CARD_PROPS, raw.r, ctx, path + '.r');
    if (Object.keys(r).length) card.r = r;
    return card;
  }

  // ---------- الهوية ----------
  function normalizeTokens(raw, ctx, path) {
    var out = {}, src = isObj(raw) ? raw : {};
    Object.keys(TOKEN_DEFS).forEach(function (k) {
      var v = has(src, k) ? cleanVal(TOKEN_DEFS[k], src[k], ctx) : undefined;
      if (has(src, k) && v === undefined && ctx) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' });
      out[k] = v === undefined ? TOKEN_DEFS[k].def : v;
    });
    if (ctx) Object.keys(src).forEach(function (k) { if (!has(TOKEN_DEFS, k)) ctx.issues.push({ path: path + '.' + k, code: 'unknown_token' }); });
    return out;
  }

  // ---------- الروابط (Slug) ----------
  function slugify(title) {
    var s = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/g, '');
    return s || 'page';
  }
  function validateSlug(slug, pages, selfId) {
    if (typeof slug !== 'string' || !SLUG_RE.test(slug) || slug.length > 48) return { ok: false, reason: 'format' };
    if (RESERVED_SLUGS.indexOf(slug) !== -1) return { ok: false, reason: 'reserved' };
    for (var i = 0; i < (pages || []).length; i++) if (pages[i].slug === slug && pages[i].id !== selfId) return { ok: false, reason: 'duplicate' };
    return { ok: true };
  }
  function uniqueSlug(base, taken) {
    var s = base, k = 1;
    while (RESERVED_SLUGS.indexOf(s) !== -1 || taken[s]) { k++; s = base.slice(0, 44) + '-' + k; }
    taken[s] = 1;
    return s;
  }

  // ---------- الصفحات ----------
  function normalizePage(raw, ctx, path) {
    if (!isObj(raw)) return null;
    var isSys = typeof raw.id === 'string' && SYSTEM_PAGES.indexOf(raw.id) !== -1 && raw.kind === 'system';
    var kind = isSys ? 'system' : (raw.kind === 'dynamic' ? 'dynamic' : 'editorial');
    var id = isSys ? raw.id : uniqueId(ctx, raw.id, 'page');
    if (isSys) { if (ctx.pageIds[id]) { ctx.issues.push({ path: path, code: 'dup_id' }); return null; } ctx.pageIds[id] = 1; ctx.ids[id] = 1; }
    var page = { id: id, kind: kind };
    if (isSys) { page.slug = id; ctx.slugs[id] = 1; }
    else {
      var want = (typeof raw.slug === 'string' && validateSlug(raw.slug, [], '').ok) ? raw.slug : slugify(raw.title || id);
      var slug = uniqueSlug(want, ctx.slugs);
      if (slug !== raw.slug) ctx.issues.push({ path: path + '.slug', code: 'slug_changed' });
      page.slug = slug;
    }
    page.title = U.text(typeof raw.title === 'string' ? raw.title : '', LIMITS.title) || (isSys ? id : 'صفحة');
    page.visible = isSys ? true : raw.visible !== false;
    var nav = isObj(raw.nav) ? raw.nav : {};
    var ord = Math.round(Number(nav.order));
    page.nav = { on: nav.on === true, label: U.text(typeof nav.label === 'string' ? nav.label : '', 24), order: isFinite(ord) ? Math.min(99, Math.max(0, ord)) : 50 };
    if (kind === 'dynamic') {
      var b = cleanBinding(raw.bind);
      if (!b) { ctx.issues.push({ path: path + '.bind', code: 'invalid_value' }); b = { src: 'all', sort: 'default', limit: 12 }; }
      page.bind = b;
    }
    page.p = cleanProps(PAGE_PROPS, raw.p, ctx, path + '.p', false);
    var r = cleanResponsive(PAGE_PROPS, raw.r, ctx, path + '.r');
    if (Object.keys(r).length) page.r = r;
    var secs = [];
    (Array.isArray(raw.sections) ? raw.sections : []).forEach(function (s, i) {
      if (secs.length >= LIMITS.sectionsPerPage) { if (i === LIMITS.sectionsPerPage) ctx.issues.push({ path: path + '.sections', code: 'limit_sections' }); return; }
      var n = normalizeNode(s, ctx, path + '.sections[' + i + ']', 1, ['section']);
      if (n) secs.push(n);
    });
    page.sections = secs;
    return page;
  }

  function newCtx() { return { issues: [], ids: {}, seq: 0, nodes: 0, cardIds: {}, blockIds: (U.legacy && U.legacy.blockIds) || [], slugs: {}, pageIds: {} }; }

  // ---------- التصميم الكامل ----------
  function normalizeDesign(raw) {
    var ctx = newCtx(), src = isObj(raw) ? raw : {};
    var tokens = normalizeTokens(src.tokens, ctx, 'tokens');

    var presets = [];
    (Array.isArray(src.presets) ? src.presets : []).forEach(function (p, i) {
      if (!isObj(p) || presets.length >= LIMITS.presets) return;
      presets.push({ id: uniqueId(ctx, p.id, 'preset'), name: U.text(typeof p.name === 'string' ? p.name : '', LIMITS.name) || 'هوية', tokens: normalizeTokens(p.tokens, ctx, 'presets[' + i + '].tokens') });
    });

    var cards = [], hasClassic = false;
    (Array.isArray(src.cards) ? src.cards : []).forEach(function (c, i) {
      if (cards.length >= LIMITS.cards) { if (i === LIMITS.cards) ctx.issues.push({ path: 'cards', code: 'limit_cards' }); return; }
      var card = normalizeCard(c, ctx, 'cards[' + i + ']');
      if (card) { cards.push(card); if (card.id === 'classic') hasClassic = true; ctx.cardIds[card.id] = 1; }
    });
    if (!hasClassic) {
      ctx.ids.classic = ctx.ids.classic || 1;
      cards.unshift({ id: 'classic', name: 'الافتراضي', layout: 'classic', p: {}, comps: DEFAULT_CARD_COMPS.map(function (c) { return { c: c, on: true, p: {} }; }) });
      ctx.cardIds.classic = 1;
    }

    var pages = [];
    (Array.isArray(src.pages) ? src.pages : []).forEach(function (p, i) {
      if (pages.length >= LIMITS.pages) { if (i === LIMITS.pages) ctx.issues.push({ path: 'pages', code: 'limit_pages' }); return; }
      var page = normalizePage(p, ctx, 'pages[' + i + ']');
      if (page) pages.push(page);
    });
    SYSTEM_PAGES.forEach(function (id) {
      if (!ctx.pageIds[id]) {
        ctx.pageIds[id] = 1; ctx.ids[id] = 1; ctx.slugs[id] = 1;
        pages.push({ id: id, kind: 'system', slug: id, title: id, visible: true, nav: { on: false, label: '', order: 50 }, p: {}, sections: [] });
        if (Array.isArray(src.pages) && src.pages.some(function (p) { return isObj(p) && p.id === id; })) ctx.issues.push({ path: 'pages.' + id, code: 'system_page_restored' });
      }
    });

    var parts = [];
    (Array.isArray(src.parts) ? src.parts : []).forEach(function (p, i) {
      if (!isObj(p) || parts.length >= LIMITS.parts) return;
      var kind = p.kind === 'card' ? 'card' : (p.kind === 'component' ? 'component' : 'section');
      var pctx = newCtx(); pctx.cardIds = ctx.cardIds; pctx.maxNodes = LIMITS.partNodes; pctx.issues = ctx.issues;
      var entry = { id: uniqueId(ctx, p.id, 'part'), name: U.text(typeof p.name === 'string' ? p.name : '', LIMITS.name) || 'جزء', kind: kind };
      if (kind === 'card') { var cd = normalizeCard(p.card, pctx, 'parts[' + i + '].card'); if (!cd) return; entry.card = cd; }
      else { var nd = normalizeNode(p.node, pctx, 'parts[' + i + '].node', 1, [kind]); if (!nd) return; entry.node = nd; }
      parts.push(entry);
    });

    var roles = {};
    if (isObj(src.roles)) Object.keys(src.roles).forEach(function (k) {
      if (CARD_ROLES.indexOf(k) === -1) { ctx.issues.push({ path: 'roles.' + k, code: 'unknown_role' }); return; }
      if (typeof src.roles[k] === 'string' && has(ctx.cardIds, src.roles[k]) && src.roles[k] !== 'classic') roles[k] = src.roles[k];
      else if (src.roles[k] !== 'classic') ctx.issues.push({ path: 'roles.' + k, code: 'invalid_value' });
    });
    var design = { v: VERSION, tokens: tokens, presets: presets, cards: cards, roles: roles, listing: normalizeBlock(LISTING_DEF, src.listing, ctx, 'listing'), cartBar: normalizeBlock(CARTBAR_DEF, src.cartBar, ctx, 'cartBar'), pages: pages, parts: parts };
    var size = JSON.stringify(design).length;
    var ok = size <= LIMITS.chars;
    if (!ok) ctx.issues.push({ path: '', code: 'too_large' });
    return { ok: ok, design: ok ? design : null, issues: ctx.issues, size: size };
  }

  // ---------- الوراثة والتجاوزات ----------
  // chain: [{ level: 'page'|'section'|'element', node }] من الأعلى للأدنى. inheritMap: { خاصية: مفتاح هوية } للقيم الأصلية من الهوية العامة.
  function resolveProps(tokens, chain, device, inheritMap) {
    var out = {}, source = {}, cas = CASCADE[device] || [];
    Object.keys(inheritMap || {}).forEach(function (k) {
      var tk = inheritMap[k];
      if (tokens && has(tokens, tk)) { out[k] = tokens[tk]; source[k] = 'global'; }
    });
    (chain || []).forEach(function (lv) {
      var n = (lv && lv.node) || {};
      function apply(o) { if (!o) return; Object.keys(o).forEach(function (k) { out[k] = o[k]; source[k] = lv.level; }); }
      apply(n.p);
      cas.forEach(function (d) { apply(n.r && n.r[d]); });
    });
    return { value: out, source: source };
  }
  function slot(node, device, create) {
    if (device === 'desktop' || !device) { if (create && !node.p) node.p = {}; return node.p; }
    if (create) { if (!node.r) node.r = {}; if (!node.r[device]) node.r[device] = {}; }
    return node.r && node.r[device];
  }
  function setProp(node, key, value, device) { slot(node, device, true)[key] = value; return node; }
  function isOverridden(node, key, device) { var s = slot(node, device, false); return !!s && has(s, key); }
  function resetProp(node, key, device) {
    var s = slot(node, device, false);
    if (s && has(s, key)) delete s[key];
    if (device && device !== 'desktop' && node.r) {
      if (node.r[device] && !Object.keys(node.r[device]).length) delete node.r[device];
      if (!Object.keys(node.r).length) delete node.r;
    }
    return node;
  }

  // ---------- الترحيل من النظام القديم (بلا حذف ولا مساس بالحقول القديمة) ----------
  var LEGACY_RADIUS = { sharp: 'none', soft: 'md', round: 'lg', pill: 'pill' };
  var LEGACY_DENSITY = { normal: 'cozy', comfy: 'airy', compact: 'compact' };
  var LEGACY_MOTION = { full: 'normal', subtle: 'subtle', off: 'off' };
  var LEGACY_SHADOW = { auto: 'soft', none: 'none', lift: 'lift', glow: 'lift' };
  var LEGACY_BTN_FILL = { gradient: 'solid', solid: 'solid', outline: 'outline' };
  function fromLegacy(profile) {
    var p = isObj(profile) ? profile : {}, look = isObj(p.look) ? p.look : {};
    var t = {};
    [['primaryColor', 'color.primary'], ['secondaryColor', 'color.secondary'], ['pageBgColor', 'color.bg'], ['cardColor', 'color.surface'], ['textColor', 'color.text']].forEach(function (m) {
      if (typeof p[m[0]] === 'string' && p[m[0]]) t[m[1]] = p[m[0]];
    });
    if (look.radius && has(LEGACY_RADIUS, look.radius)) t['shape.radius'] = LEGACY_RADIUS[look.radius];
    if (look.font_body) t['font.body'] = look.font_body;
    if (look.font_head) t['font.head'] = look.font_head === 'same' ? (look.font_body || 'cairo') : look.font_head;
    if (look.font_size) t['type.scale'] = look.font_size;
    if (look.btn_shape) t['btn.shape'] = look.btn_shape;
    if (look.btn_fill && has(LEGACY_BTN_FILL, look.btn_fill)) t['btn.style'] = LEGACY_BTN_FILL[look.btn_fill];
    if (look.density && has(LEGACY_DENSITY, look.density)) t['space.density'] = LEGACY_DENSITY[look.density];
    if (look.container) t['space.container'] = look.container;
    if (look.motion && has(LEGACY_MOTION, look.motion)) t['motion.level'] = LEGACY_MOTION[look.motion];
    if (look.card_shadow && has(LEGACY_SHADOW, look.card_shadow)) t['shape.shadow'] = LEGACY_SHADOW[look.card_shadow];
    if (look.icons) t['icon.style'] = look.icons;

    var L = U.legacy || {};
    var blocks = Array.isArray(p.homeBlocks) && L.normalizeHomeBlocks ? L.normalizeHomeBlocks(p.homeBlocks) : (L.defaultHomeBlocks ? L.defaultHomeBlocks() : []);
    var sections = blocks.map(function (b) { var s = { id: 'b-' + b.id, t: 'block', p: { block: b.id } }; if (b.on === false) s.off = true; return s; });

    var comps = DEFAULT_CARD_COMPS.map(function (c) { return { c: c, on: true, p: {} }; });
    var hide = { desc: look.card_desc === 'hidden', oldPrice: look.card_oldprice === 'hidden', stock: look.card_stock === 'hidden', wishlist: look.card_wish === 'hidden' };
    comps.forEach(function (c) { if (hide[c.c]) c.on = false; });
    if (look.card_desc === 'shown') comps.splice(4, 0, { c: 'desc', on: true, p: {} });
    var card = { id: 'classic', name: 'الافتراضي', layout: 'classic', comps: comps, p: {} };

    return normalizeDesign({ v: VERSION, tokens: t, cards: [card], pages: [{ id: 'home', kind: 'system', sections: sections }] });
  }

  function inheritFor(type) {
    var def = has(SECTIONS, type) ? SECTIONS[type] : (has(COMPONENTS, type) ? COMPONENTS[type] : null), out = {};
    Object.keys(STYLE_INHERIT).forEach(function (k) { out[k] = STYLE_INHERIT[k]; });
    if (def && def.inherit) Object.keys(def.inherit).forEach(function (k) { out[k] = def.inherit[k]; });
    return out;
  }

  // ---------- أدوات التسوق: تصفية/ترتيب/ترقيم صفحة المنتجات + شريط السلة الثابت ----------
  var LISTING_DEF = { on: { t: 'bool', def: false }, chips: E(['off', 'categories', 'brands'], 'categories'), style: E(['pills', 'underline', 'boxed'], 'pills'), counts: { t: 'bool', def: true },
    sort: { t: 'bool', def: true }, pager: E(['off', 'pages', 'more'], 'pages'), perPage: { t: 'int', min: 4, max: 48, def: 12 } };
  var CARTBAR_DEF = { on: { t: 'bool', def: false }, style: E(['bar', 'pill', 'compact'], 'bar'), label: { t: 'text', max: 20, def: 'عرض السلة' }, showTotal: { t: 'bool', def: true } };
  function normalizeBlock(defs, raw, ctx, path) {
    var out = {}, src = isObj(raw) ? raw : {};
    Object.keys(defs).forEach(function (k) {
      var v = has(src, k) ? cleanVal(defs[k], src[k], ctx) : undefined;
      if (has(src, k) && v === undefined) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' });
      out[k] = (v === undefined || (defs[k].t === 'text' && !v)) ? defs[k].def : v;
    });
    Object.keys(src).forEach(function (k) { if (!has(defs, k)) ctx.issues.push({ path: path + '.' + k, code: 'unknown_prop' }); });
    return out;
  }

  // سلسلة ترحيل مستقبلية: MIGRATIONS[n] تحوّل من النسخة n إلى n+1
  var MIGRATIONS = {};
  function migrate(rawDesign, profile) {
    if (!isObj(rawDesign) || rawDesign.v === undefined || rawDesign.v === null) {
      var r0 = fromLegacy(profile); r0.from = 'legacy'; return r0;
    }
    var v = Number(rawDesign.v), cur = rawDesign;
    if (!isFinite(v) || v < 1) { var r1 = fromLegacy(profile); r1.from = 'legacy'; return r1; }
    if (v > VERSION) return { ok: false, design: null, issues: [{ path: 'v', code: 'too_new' }], from: 'future' };
    while (v < VERSION) { var fn = MIGRATIONS[v]; if (!fn) return { ok: false, design: null, issues: [{ path: 'v', code: 'no_migration' }], from: 'v' + v }; cur = fn(cur); v++; }
    var r2 = normalizeDesign(cur); r2.from = 'v' + VERSION; return r2;
  }

  return {
    VERSION: VERSION, DEVICES: DEVICES, LIMITS: LIMITS, TOKEN_DEFS: TOKEN_DEFS, STYLE_PROPS: STYLE_PROPS, COMPONENTS: COMPONENTS, SECTIONS: SECTIONS,
    SYSTEM_PAGES: SYSTEM_PAGES, RESERVED_SLUGS: RESERVED_SLUGS, CARD_COMPONENTS: CARD_COMPONENTS, CARD_LAYOUTS: CARD_LAYOUTS, CARD_ROLES: CARD_ROLES, ICONS: ICONS, LISTING_DEF: LISTING_DEF, CARTBAR_DEF: CARTBAR_DEF, BIND_SOURCES: BIND_SOURCES,
    normalizeDesign: normalizeDesign, normalizeTokens: function (r) { return normalizeTokens(r, null, ''); }, cleanGo: cleanGo, cleanBinding: cleanBinding,
    STYLE_INHERIT: STYLE_INHERIT, inheritFor: inheritFor, PAGE_PROPS: PAGE_PROPS, CARD_PROPS: CARD_PROPS, resolveProps: resolveProps, setProp: setProp, resetProp: resetProp, isOverridden: isOverridden,
    validateSlug: validateSlug, slugify: slugify, fromLegacy: fromLegacy, migrate: migrate, MIGRATIONS: MIGRATIONS,
    defaultDesign: function () { return normalizeDesign({}).design; }
  };
}

const DesignSchema = createDesignSchema({
  text: dsText, imageUrl: dsImageUrl, allowed: DESIGN_LOOK_ALLOWED,
  legacy: { normalizeHomeBlocks, defaultHomeBlocks, blockIds: Object.keys(BLOCK_DEFS) }
});

// ---- مخزن التصميم v2 + مساراته (مولَّد من design-store.js و design-routes.worker.js) ----
function createDesignStore(S, bucket, opts) {
  'use strict';
  var HISTORY_MAX = (opts && opts.historyMax) || 20;
  var TENANT_RE = /^[a-z0-9_-]{1,100}$/;
  var MAX_ISSUES = 50;

  function key(tenant, name) {
    if (typeof tenant !== 'string' || !TENANT_RE.test(tenant)) throw new Error('bad_tenant');
    return 'design/' + tenant + '/' + name;
  }
  function now() { return new Date().toISOString(); }
  function isVer(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 1 && v <= 1000000; }

  async function readJson(k) {
    var o = await bucket.get(k);
    if (!o) return null;
    var data = null;
    try { data = JSON.parse(await o.text()); } catch (e) { data = null; }
    return { etag: o.etag, data: data };
  }
  // كتابة مشروطة: cur = ما قرأناه (أو null إن لم يكن موجوداً). تُرجع true عند النجاح، false عند تعارض.
  async function writeCas(k, value, cur) {
    var res = await bucket.put(k, JSON.stringify(value), {
      httpMetadata: { contentType: 'application/json' },
      onlyIf: cur ? { etagMatches: cur.etag } : { etagDoesNotMatch: '*' }
    });
    return res !== null && res !== undefined;
  }
  async function updateIndex(tenant, mutator) {
    var k = key(tenant, 'history.json');
    for (var i = 0; i < 5; i++) {
      var cur = await readJson(k);
      var arr = cur && Array.isArray(cur.data) ? cur.data : [];
      var next = mutator(arr.slice());
      if (await writeCas(k, next, cur)) return next;
    }
    return null;
  }

  // يتحقق ويُعيد تطبيع تصميم قادم من العميل أو من نسخة قديمة. يرفض ما بلا رقم نسخة (لا استبدال صامت بالافتراضي).
  function validate(design) {
    if (!design || typeof design !== 'object' || Array.isArray(design) || design.v === undefined || design.v === null) return { ok: false, error: 'invalid', issues: [{ path: 'v', code: 'missing_version' }] };
    var r = S.migrate(design, null);
    if (!r.ok) {
      var tooNew = r.issues && r.issues.some(function (i) { return i.code === 'too_new'; });
      var tooLarge = r.issues && r.issues.some(function (i) { return i.code === 'too_large'; });
      return { ok: false, error: tooNew ? 'too_new' : (tooLarge ? 'too_large' : 'invalid'), issues: (r.issues || []).slice(0, MAX_ISSUES) };
    }
    return { ok: true, design: r.design, issues: (r.issues || []).slice(0, MAX_ISSUES) };
  }

  async function getState(tenant) {
    var res = await Promise.all([readJson(key(tenant, 'draft.json')), readJson(key(tenant, 'published.json'))]);
    return { draft: res[0] && res[0].data ? res[0].data : null, published: res[1] && res[1].data ? res[1].data : null };
  }
  async function getPublished(tenant) {
    var p = await readJson(key(tenant, 'published.json'));
    return p && p.data ? p.data : null;
  }

  async function saveDraft(tenant, design, baseRev, by) {
    if (typeof baseRev !== 'number' || Math.floor(baseRev) !== baseRev || baseRev < 0) return { ok: false, error: 'invalid', issues: [{ path: 'baseRev', code: 'invalid_value' }] };
    var v = validate(design);
    if (!v.ok) return v;
    var k = key(tenant, 'draft.json');
    var cur = await readJson(k);
    var curRev = cur && cur.data && cur.data.rev ? cur.data.rev : 0;
    if (baseRev !== curRev) return { ok: false, error: 'conflict', currentRev: curRev };
    var next = { rev: curRev + 1, updatedAt: now(), by: String(by || '').slice(0, 120), design: v.design };
    if (!(await writeCas(k, next, cur))) {
      var again = await readJson(k);
      return { ok: false, error: 'conflict', currentRev: again && again.data && again.data.rev ? again.data.rev : 0 };
    }
    return { ok: true, rev: next.rev, updatedAt: next.updatedAt, design: v.design, issues: v.issues };
  }

  // استبدال المسودة مباشرة (للاسترجاع/إعادة الضبط): لا baseRev لأن المستخدم يطلب ذلك صراحة
  async function overwriteDraft(tenant, design, by) {
    var k = key(tenant, 'draft.json');
    for (var i = 0; i < 4; i++) {
      var cur = await readJson(k);
      var curRev = cur && cur.data && cur.data.rev ? cur.data.rev : 0;
      var next = { rev: curRev + 1, updatedAt: now(), by: String(by || '').slice(0, 120), design: design };
      if (await writeCas(k, next, cur)) return { ok: true, rev: next.rev, updatedAt: next.updatedAt };
    }
    return { ok: false, error: 'conflict' };
  }

  async function publish(tenant, by, expectRev, note) {
    var dk = key(tenant, 'draft.json');
    var draft = await readJson(dk);
    if (!draft || !draft.data || !draft.data.design) return { ok: false, error: 'no_draft' };
    if (expectRev !== draft.data.rev) return { ok: false, error: 'conflict', currentRev: draft.data.rev };
    var v = validate(draft.data.design);
    if (!v.ok) return v;
    var pk = key(tenant, 'published.json');
    var pub = await readJson(pk);
    var version = (pub && pub.data && pub.data.version ? pub.data.version : 0) + 1;
    var cleanNote = typeof note === 'string' ? note.replace(/[<>]/g, '').slice(0, 60) : '';
    var at = now();
    var entry = { version: version, publishedAt: at, by: String(by || '').slice(0, 120), note: cleanNote, design: v.design };
    var hist = { version: version, at: at, by: entry.by, note: cleanNote, design: v.design };
    // المنشور هو نقطة التسلسل: نكتبه أولاً مشروطاً بـETag، والفائز فقط يكتب نسخة السجل (فلا يستبدل خاسرٌ نسخة فائز).
    if (!(await writeCas(pk, entry, pub))) return { ok: false, error: 'conflict', currentRev: draft.data.rev };
    await bucket.put(key(tenant, 'history/' + version + '.json'), JSON.stringify(hist), { httpMetadata: { contentType: 'application/json' } });
    var dropped = [];
    await updateIndex(tenant, function (arr) {
      arr.push({ version: version, at: at, by: entry.by, note: cleanNote, size: JSON.stringify(v.design).length });
      arr.sort(function (a, b) { return a.version - b.version; });
      while (arr.length > HISTORY_MAX) dropped.push(arr.shift().version);
      return arr;
    });
    for (var i = 0; i < dropped.length; i++) { try { await bucket.delete(key(tenant, 'history/' + dropped[i] + '.json')); } catch (e) { /* غير حرج */ } }
    return { ok: true, version: version, publishedAt: at, issues: v.issues };
  }

  async function listHistory(tenant) {
    var idx = await readJson(key(tenant, 'history.json'));
    var arr = idx && Array.isArray(idx.data) ? idx.data : [];
    return arr.slice().sort(function (a, b) { return b.version - a.version; });
  }

  // الاسترجاع يضع النسخة القديمة في المسودة فقط؛ لا ينشر. يعاد التحقق منها بالمخطط الحالي (قد يكون تطوّر).
  async function restore(tenant, version, by) {
    if (!isVer(version)) return { ok: false, error: 'invalid', issues: [{ path: 'version', code: 'invalid_value' }] };
    var h = await readJson(key(tenant, 'history/' + version + '.json'));
    if (!h || !h.data || !h.data.design) return { ok: false, error: 'not_found' };
    var v = validate(h.data.design);
    if (!v.ok) return v;
    var w = await overwriteDraft(tenant, v.design, by);
    if (!w.ok) return w;
    return { ok: true, rev: w.rev, updatedAt: w.updatedAt, design: v.design, restoredVersion: version, issues: v.issues };
  }

  // إعادة المسودة إلى المنشور الحالي (تجاهل التعديلات غير المنشورة). بلا منشور: تُحذف المسودة.
  async function resetDraft(tenant, by) {
    var pub = await getPublished(tenant);
    if (!pub || !pub.design) { await bucket.delete(key(tenant, 'draft.json')); return { ok: true, rev: 0, design: null }; }
    var w = await overwriteDraft(tenant, pub.design, by);
    if (!w.ok) return w;
    return { ok: true, rev: w.rev, updatedAt: w.updatedAt, design: pub.design };
  }

  return { getState: getState, getPublished: getPublished, saveDraft: saveDraft, publish: publish, listHistory: listHistory, restore: restore, resetDraft: resetDraft, HISTORY_MAX: HISTORY_MAX };
}

// مسارات التصميم v2: المسودة / النشر / السجل. تُدمج حرفياً بالووركر عبر gen-worker-design.cjs (لا تُعدَّل داخل worker.js).
// تعتمد على دوال الووركر العامة: jsonResponse, memRateLimit, recordAuditLog, buildAndStoreStorefront, buildAndStoreTenantTheme, pharmacyCache.
// الصلاحية: dispatchAdminRoutes يتحقق قبلها (مالك/مدير/مشرف عام فقط؛ موظف الكوزمتك محجوب لأن المسارات ليست ضمن استثنائه).
const DESIGN_NO_STORE = { "Cache-Control": "no-store" };
function designReply(request, data, status) { return jsonResponse(data, status || 200, request, DESIGN_NO_STORE); }
function designStore(env) { return createDesignStore(DesignSchema, env.MY_BUCKET); }

const DESIGN_ERRORS = {
  invalid: [400, "التصميم غير صالح"],
  too_large: [413, "حجم التصميم أكبر من المسموح"],
  too_new: [409, "هذا التصميم من نسخة أحدث من المنصة"],
  conflict: [409, "تغيّرت المسودة من مكان آخر؛ حمّلي آخر نسخة ثم أعيدي التعديل"],
  no_draft: [409, "لا توجد مسودة لنشرها"],
  not_found: [404, "النسخة المطلوبة غير موجودة"]
};
function designFail(request, r) {
  const e = DESIGN_ERRORS[r && r.error] || [500, "تعذر تنفيذ العملية"];
  const out = { success: false, error: (r && r.error) || "failed", message: e[1] };
  if (r && r.issues) out.issues = r.issues;
  if (r && typeof r.currentRev === "number") out.currentRev = r.currentRev;
  return designReply(request, out, e[0]);
}
async function readDesignBody(request) {
  const raw = await request.text();
  if (raw.length > DesignSchema.LIMITS.chars + 4000) return { status: 413 };
  try {
    const b = JSON.parse(raw || "{}");
    return { body: (b && typeof b === "object" && !Array.isArray(b)) ? b : {} };
  } catch (e) { return { status: 400 }; }
}
function designGate(c, key, max) {
  if (!c.env.MY_BUCKET) return designReply(c.request, { success: false, message: "تخزين التصميم غير مهيّأ" }, 503);
  if (!memRateLimit(`${key}:${c.clientIP}`, max, 60)) return designReply(c.request, { success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429);
  return null;
}

// يقرأ المنشور فقط (لا المسودة أبداً) لدمجه بلقطة المتجر. أي فشل = لقطة بلا تصميم v2 (المتجر يعمل بالنظام الحالي).
async function readPublishedDesignForSnapshot(env, tenantId) {
  try {
    if (!env.MY_BUCKET) return null;
    const pub = await designStore(env).getPublished(tenantId);
    return pub && pub.design ? pub : null;
  } catch (e) { return null; }
}

async function designRefreshStorefront(c) {
  const { request, env, tenantId } = c;
  const snap = await buildAndStoreStorefront(tenantId, env).catch(() => null);
  await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
  try {
    const cache = caches.default;
    const themeUrl = new URL("/api/theme", request.url);
    themeUrl.searchParams.set("pharmacy", tenantId);
    await cache.delete(new Request(themeUrl.toString()));
  } catch (e) { /* غير حرج */ }
  pharmacyCache.delete(tenantId);
  return !!snap;
}

// GET /api/admin/design — الحالة الكاملة (مسودة + منشور). إن لم يوجد شيء تُعاد بذرة مبنية من التصميم القديم دون حفظها.
async function routeAdminDesignGet(c) {
  const { request, env, tenantId, pharmacy } = c;
  const g = designGate(c, "dsg-get", 60); if (g) return g;
  try {
    const st = await designStore(env).getState(tenantId);
    let seed = null;
    if (!st.draft && !st.published) {
      const m = DesignSchema.migrate(undefined, pharmacy);
      if (m.ok) seed = { design: m.design, from: m.from, issues: (m.issues || []).slice(0, 50) };
    }
    return designReply(request, { success: true, schemaVersion: DesignSchema.VERSION, limits: DesignSchema.LIMITS, draft: st.draft, published: st.published, seed });
  } catch (err) { return designReply(request, { success: false, message: "تعذر قراءة التصميم" }, 500); }
}

// POST /api/admin/design/draft { design, baseRev } — حفظ تلقائي للمسودة. لا يظهر للزبائن.
async function routeAdminDesignSaveDraft(c) {
  const { request, env, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-draft", 90); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: rb.status === 413 ? "too_large" : "invalid" });
  try {
    const r = await designStore(env).saveDraft(tenantId, rb.body.design, rb.body.baseRev, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    return designReply(request, { success: true, rev: r.rev, updatedAt: r.updatedAt, design: r.design, issues: r.issues });
  } catch (err) { return designReply(request, { success: false, message: "تعذر حفظ المسودة" }, 500); }
}

// POST /api/admin/design/publish { expectRev, note } — ينشر المسودة (بعد إعادة التحقق) ويحدّث لقطة المتجر.
async function routeAdminDesignPublish(c) {
  const { request, env, ctx, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-pub", 12); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: "invalid" });
  try {
    const r = await designStore(env).publish(tenantId, verifiedUser.email, rb.body.expectRev, rb.body.note);
    if (!r.ok) return designFail(request, r);
    const refreshed = await designRefreshStorefront(c);
    recordAuditLog(env, ctx, "نشر تصميم المتجر (v2)", `نسخة ${r.version}`, verifiedUser.email, clientIP, tenantId);
    return designReply(request, { success: true, version: r.version, publishedAt: r.publishedAt, snapshotRebuilt: refreshed, message: "تم نشر التصميم ✓" });
  } catch (err) { return designReply(request, { success: false, message: "تعذر نشر التصميم" }, 500); }
}

// GET /api/admin/design/history — فهرس النسخ المنشورة (الأحدث أولاً)
async function routeAdminDesignHistory(c) {
  const { request, env, tenantId } = c;
  const g = designGate(c, "dsg-hist", 60); if (g) return g;
  try { return designReply(request, { success: true, max: designStore(env).HISTORY_MAX, items: await designStore(env).listHistory(tenantId) }); }
  catch (err) { return designReply(request, { success: false, message: "تعذر قراءة السجل" }, 500); }
}

// POST /api/admin/design/restore { version } — يضع نسخة قديمة في المسودة (لا ينشر).
async function routeAdminDesignRestore(c) {
  const { request, env, ctx, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-restore", 12); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: "invalid" });
  try {
    const r = await designStore(env).restore(tenantId, rb.body.version, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    recordAuditLog(env, ctx, "استرجاع نسخة تصميم إلى المسودة", `نسخة ${r.restoredVersion}`, verifiedUser.email, clientIP, tenantId);
    return designReply(request, { success: true, rev: r.rev, updatedAt: r.updatedAt, design: r.design, restoredVersion: r.restoredVersion });
  } catch (err) { return designReply(request, { success: false, message: "تعذر الاسترجاع" }, 500); }
}

// POST /api/admin/design/reset-draft — تجاهل التعديلات غير المنشورة (المسودة = المنشور الحالي)
async function routeAdminDesignResetDraft(c) {
  const { request, env, tenantId } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-reset", 12); if (g) return g;
  try {
    const r = await designStore(env).resetDraft(tenantId, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    return designReply(request, { success: true, rev: r.rev, design: r.design });
  } catch (err) { return designReply(request, { success: false, message: "تعذر إعادة الضبط" }, 500); }
}

function sanitizeLookInput(rawLook) {
  const out = {};
  const src = (rawLook && typeof rawLook === "object") ? rawLook : {};
  for (const key of Object.keys(DESIGN_LOOK_ALLOWED)) {
    const v = src[key];
    if (typeof v === "string" && DESIGN_LOOK_ALLOWED[key].includes(v)) out[key] = v;
  }
  return out;
}

function sanitizeDesignColors(rawColors) {
  const out = {};
  const src = (rawColors && typeof rawColors === "object") ? rawColors : {};
  for (const key of DESIGN_COLOR_KEYS) {
    if (!(key in src)) continue;
    const v = src[key];
    if (typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v)) out[key] = v.toUpperCase();
    else if (v === "" && !DESIGN_COLOR_REQUIRED.has(key)) out[key] = "";
  }
  return out;
}

// POST /api/admin/look/save (مالك الصيدلية / المدير / المشرف العام)
async function routeAdminLookSave(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  if (!memRateLimit(`look:${clientIP}`, 20, 60)) return jsonResponse({ success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429, request);
  try {
    const rawText = await request.text();
    if (rawText.length > DESIGN_MAX_BODY_CHARS) return jsonResponse({ success: false, message: "حجم التصميم أكبر من المسموح" }, 413, request);
    let body = {};
    try { body = JSON.parse(rawText || "{}"); } catch (e) { return jsonResponse({ success: false, message: "بيانات غير صالحة" }, 400, request); }
    if (!body || typeof body !== "object") body = {};

    const look = sanitizeLookInput(body.look);
    const colors = sanitizeDesignColors(body.colors);
    const hasBlocks = Array.isArray(body.homeBlocks);
    const hasCopy = !!body.copy && typeof body.copy === "object" && !Array.isArray(body.copy);
    const homeBlocks = hasBlocks ? normalizeHomeBlocks(body.homeBlocks) : null;
    const copy = hasCopy ? normalizeCopy(body.copy) : null;
    const hasHero = !!body.heroDesign && typeof body.heroDesign === "object" && !Array.isArray(body.heroDesign);
    const heroDesign = hasHero ? normalizeHeroDesign(body.heroDesign) : null;

    if (!Object.keys(look).length && !Object.keys(colors).length && !hasBlocks && !hasCopy && !hasHero) {
      return jsonResponse({ success: false, message: "لا توجد قيم تصميم صالحة" }, 400, request);
    }
    const fields = { ...colors };
    const mask = Object.keys(colors);
    if (Object.keys(look).length) { fields.look = look; mask.push("look"); }
    if (hasBlocks) { fields.homeBlocks = homeBlocks; mask.push("homeBlocks"); }
    if (hasCopy) { fields.copy = copy; mask.push("copy"); }
    if (hasHero) { fields.heroDesign = heroDesign; mask.push("heroDesign"); }
    await firestorePatchFields(env, `pharmacies/${tenantId}`, fields, mask);

    // لقطة المتجر والثيم تُحدَّث فوراً (بلا قراءات إضافية للزوار)
    const snap = await buildAndStoreStorefront(tenantId, env).catch(() => null);
    await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
    try {
      const cache = caches.default;
      const themeUrl = new URL("/api/theme", request.url);
      themeUrl.searchParams.set("pharmacy", tenantId);
      await cache.delete(new Request(themeUrl.toString()));
    } catch (e) { /* غير حرج */ }
    pharmacyCache.delete(tenantId);

    recordAuditLog(env, ctx, "حفظ تصميم المتجر", `${Object.keys(look).length} خيار + ${Object.keys(colors).length} لون${hasBlocks ? " + كتل" : ""}${hasHero ? " + هيرو" : ""}${hasCopy ? " + نصوص" : ""}`, verifiedUser.email, clientIP, tenantId);
    return jsonResponse({ success: true, look, colors, homeBlocks, copy, heroDesign, snapshotRebuilt: !!snap, message: "تم نشر التصميم ✓" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر حفظ التصميم: " + err.message }, 500, request);
  }
}

// POST /api/admin/orders/status (مشرف)
async function routeAdminOrdersStatus(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  try {
    const body = await request.json();
    const orderId = String(body.orderId || "");
    const newStatus = String(body.status || "");
    if (!/^[^\/]{3,60}$/.test(orderId) || !ORDER_STATUSES_ALLOWED.includes(newStatus)) {
      return jsonResponse({ success: false, message: "بيانات الحالة غير صالحة" }, 400, request);
    }
    if (newStatus.includes("ملغي")) {
      const result = await cancelOrderAndRestoreStock(env, tenantId, orderId, { newStatus });
      if (!result.ok) return jsonResponse({ success: false, message: result.message }, result.code || 400, request);
      if (result.stockPatch) ctx.waitUntil(patchCatalogStockInR2(env, tenantId, result.stockPatch).catch(() => {}));
      recordAuditLog(env, ctx, "إلغاء طلب وإرجاع المخزون", orderId, verifiedUser.email, clientIP, tenantId);
      return jsonResponse({ success: true, message: result.message }, 200, request);
    }
    // 🛡️ (v7.5.1) ترميز orderId داخل مسار Firestore
    const safeOrderPath = `pharmacies/${tenantId}/orders/${encodeURIComponent(orderId)}`;
    const existing = await firestoreAdminRequest("GET", safeOrderPath, env);
    if (!existing || !existing.fields) return jsonResponse({ success: false, message: "الطلب غير موجود" }, 404, request);
    const currentStatus = String(parseFirestoreDocument(existing.fields).status || "");
    if (currentStatus.includes("ملغي")) {
      return jsonResponse({ success: false, message: "لا يمكن إعادة تفعيل طلب ملغي (المخزون أُرجع). أنشئي طلباً جديداً." }, 409, request);
    }
    await firestorePatchFields(env, safeOrderPath, { status: newStatus }, ["status"]);
    return jsonResponse({ success: true, message: "تم تحديث حالة الطلب" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر تحديث الحالة: " + err.message }, 500, request);
  }
}

// POST /api/admin/storefront/rebuild (مشرف)
async function routeAdminStorefrontRebuild(c) {
  const { request, env, tenantId } = c;
  try {
    const snap = await buildAndStoreStorefront(tenantId, env);
    if (!snap) return jsonResponse({ success: false, message: "تعذر بناء لقطة المتجر" }, 502, request);
    return jsonResponse({ success: true, categories: snap.categories.length, bundles: snap.bundles.length }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر تحديث لقطة المتجر: " + err.message }, 500, request);
  }
}

// POST /api/admin/theme/rebuild (مشرف)
async function routeAdminThemeRebuild(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  try {
    const freshTheme = await buildAndStoreTenantTheme(tenantId, env);
    const cache = caches.default;
    const themeUrl = new URL("/api/theme", request.url);
    themeUrl.searchParams.set("pharmacy", tenantId);
    await cache.delete(new Request(themeUrl.toString())).catch(() => {});

    recordAuditLog(env, ctx, "إعادة بناء كاش الثيم", tenantId, verifiedUser.email, clientIP, tenantId);

    return jsonResponse({
      success: true,
      theme: freshTheme,
      message: "تم تحديث كاش الثيم فوراً ✓"
    }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر تحديث كاش الثيم: " + err.message }, 500, request);
  }
}

// GET /api/admin/master-catalog/can-manage (مشرف)
async function routeAdminMasterCatalogCanManage(c) {
  return jsonResponse({ success: true, canManage: c.admin.canManageMasterCatalog }, 200, c.request);
}

// GET /api/admin/platform-config (مشرف)
async function routeAdminPlatformConfig(c) {
  const { request, env } = c;
  if (!c.admin.isPlatformSuperAdmin) {
    return jsonResponse({ success: false, message: "⚠️ متاح للمشرف العام للمنصة فقط" }, 403, request);
  }
  return jsonResponse({
    success: true,
    platformRootDomain: env.PLATFORM_ROOT_DOMAIN || "",
    workerHostname: env.PLATFORM_WORKER_HOSTNAME || "cottanbackend.hussaindark6.workers.dev",
    cloudflareAutoDnsReady: cloudflarePagesReady(env),
    missingCloudflareEnv: missingCloudflareEnv(env),
    pagesHostname: env.PAGES_PROJECT_NAME ? pagesHost(env) : ""
  }, 200, request);
}

// GET /api/admin/payment-info (مشرف) — بيانات دفع الاشتراك للمنصة
async function routeAdminPaymentInfo(c) {
  const { request, env } = c;
  try {
    const doc = await firestoreAdminRequest("GET", "system/payment_info", env);
    return jsonResponse({ success: true, payment: doc && doc.fields ? parseFirestoreDocument(doc.fields) : {} }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر جلب بيانات الدفع: " + err.message }, 500, request);
  }
}

// POST /api/admin/master-catalog/upsert-item (مشرف)
async function routeAdminMasterCatalogUpsertItem(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, canManageMasterCatalog, masterDenied } = c.admin;
  if (!canManageMasterCatalog) return masterDenied();
  try {
    const body = await request.json();
    const { productId, data } = body;
    if (!productId || !data || typeof data !== "object") {
      return jsonResponse({ success: false, message: "بيانات الطلب غير مكتملة (productId, data)" }, 400, request);
    }

    await firestoreAdminRequest("PATCH", `system/master_catalog/products/${productId}`, env, toFirestoreFields(data));

    if (env.MY_BUCKET) {
      const r2Obj = await env.MY_BUCKET.get("master_catalog.json");
      let arr = r2Obj ? JSON.parse(await r2Obj.text()) : [];
      const idx = arr.findIndex(p => String(p.id) === String(productId));
      // استبدال كامل (مثل PATCH بلا updateMask في Firestore) حتى لا تبقى حقول قديمة محذوفة
      const replaced = { ...data, id: productId };
      if (idx > -1) arr[idx] = replaced; else arr.push(replaced);
      await env.MY_BUCKET.put("master_catalog.json", JSON.stringify(arr), {
        httpMetadata: { contentType: "application/json" }
      });
    }

    await purgeMasterCatalogCache(env, request.url);
    recordAuditLog(env, ctx, "إضافة/تعديل منتج ببنك المنتجات", productId, verifiedUser.email, clientIP, "platform");

    return jsonResponse({ success: true, message: "✅ تم حفظ الصنف ببنك المنتجات وتحديث الكاش فوراً" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء حفظ الصنف: " + err.message }, 500, request);
  }
}

// POST /api/admin/master-catalog/bulk-upsert (مشرف)
async function routeAdminMasterCatalogBulkUpsert(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, canManageMasterCatalog, masterDenied } = c.admin;
  if (!canManageMasterCatalog) return masterDenied();
  if (!env.MY_BUCKET) return jsonResponse({ success: false, message: "⚠️ سلة R2 غير مربوطة" }, 500, request);
  try {
    const body = await request.json();
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return jsonResponse({ success: false, message: "لا توجد أصناف في الطلب" }, 400, request);
    if (items.length > 500) return jsonResponse({ success: false, message: "الحد الأقصى 500 صنف بالطلب الواحد (قسّمي الملف)" }, 400, request);

    const nowIso = new Date().toISOString();
    const normalized = items.filter(it => it && typeof it === "object").map(it => normalizeMasterItem(it, nowIso));
    const writes = normalized.map(({ id, data }) => ({
      update: { name: docFullName(`system/master_catalog/products/${id}`), fields: toFirestoreFields({ ...data, updatedAt: new Date(nowIso) }) },
      updateMask: { fieldPaths: Object.keys(data) }
    }));
    for (let i = 0; i < writes.length; i += 400) await firestoreCommitPlain(env, writes.slice(i, i + 400));

    const arr = await updateMasterR2(env, (cur) => {
      const index = new Map(cur.map((p, i) => [String(p.id), i]));
      for (const { id, data } of normalized) {
        if (index.has(id)) cur[index.get(id)] = { ...cur[index.get(id)], ...data };
        else { index.set(id, cur.length); cur.push({ ...data }); }
      }
      return cur;
    });
    recordAuditLog(env, ctx, "رفع جماعي لبنك المنتجات", `${normalized.length} صنف`, verifiedUser.email, clientIP, "platform");
    return jsonResponse({ success: true, saved: normalized.length, total: arr.length, message: `✅ تم حفظ ${normalized.length} صنف` }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء الرفع الجماعي: " + err.message }, 500, request);
  }
}

// POST /api/admin/master-catalog/bulk-delete (مشرف)
async function routeAdminMasterCatalogBulkDelete(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, canManageMasterCatalog, masterDenied } = c.admin;
  if (!canManageMasterCatalog) return masterDenied();
  if (!env.MY_BUCKET) return jsonResponse({ success: false, message: "⚠️ سلة R2 غير مربوطة" }, 500, request);
  try {
    const body = await request.json();
    let ids = [];
    let more = false;
    if (body.all === true) {
      // حذف الكل يعالج حتى 6000 صنف بالطلب الواحد؛ إن بقي شيء يرجع more:true فيكرر العميل الطلب
      const listed = await listMasterCatalogIds(env, 6000);
      ids = listed.ids; more = listed.more;
    } else {
      ids = (Array.isArray(body.productIds) ? body.productIds : []).map(sanitizeMasterDocId).filter(Boolean);
      if (ids.length > 2000) return jsonResponse({ success: false, message: "الحد الأقصى 2000 صنف بالطلب الواحد" }, 400, request);
    }
    if (!ids.length) return jsonResponse({ success: true, deleted: 0, more: false, message: "لا توجد أصناف للحذف" }, 200, request);

    const writes = ids.map(id => ({ delete: docFullName(`system/master_catalog/products/${id}`) }));
    for (let i = 0; i < writes.length; i += 400) await firestoreCommitPlain(env, writes.slice(i, i + 400));

    const idSet = new Set(ids);
    await updateMasterR2(env, (cur) => (body.all === true && !more) ? [] : cur.filter(p => !idSet.has(String(p.id))));
    recordAuditLog(env, ctx, body.all === true ? "حذف كل بنك المنتجات" : "حذف أصناف من بنك المنتجات", `${ids.length} صنف`, verifiedUser.email, clientIP, "platform");
    return jsonResponse({ success: true, deleted: ids.length, more, message: `🗑️ تم حذف ${ids.length} صنف` }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء الحذف الجماعي: " + err.message }, 500, request);
  }
}

// POST /api/admin/master-catalog/delete-item (مشرف)
async function routeAdminMasterCatalogDeleteItem(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, canManageMasterCatalog, masterDenied } = c.admin;
  if (!canManageMasterCatalog) return masterDenied();
  try {
    const body = await request.json();
    const { productId } = body;
    if (!productId) return jsonResponse({ success: false, message: "productId مطلوب" }, 400, request);

    const accessToken = await getAdminAccessToken(env);
    await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/system/master_catalog/products/${productId}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${accessToken}` }
    });

    if (env.MY_BUCKET) {
      const r2Obj = await env.MY_BUCKET.get("master_catalog.json");
      if (r2Obj) {
        const arr = JSON.parse(await r2Obj.text()).filter(p => String(p.id) !== String(productId));
        await env.MY_BUCKET.put("master_catalog.json", JSON.stringify(arr), {
          httpMetadata: { contentType: "application/json" }
        });
      }
    }

    await purgeMasterCatalogCache(env, request.url);
    recordAuditLog(env, ctx, "حذف منتج من بنك المنتجات", productId, verifiedUser.email, clientIP, "platform");

    return jsonResponse({ success: true, message: "✅ تم حذف الصنف من بنك المنتجات" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء الحذف: " + err.message }, 500, request);
  }
}

// POST /api/admin/master-catalog/rebuild (مشرف)
async function routeAdminMasterCatalogRebuild(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, canManageMasterCatalog, masterDenied } = c.admin;
  if (!canManageMasterCatalog) return masterDenied();
  if (!env.MY_BUCKET) {
    return jsonResponse({ success: false, message: "⚠️ سلة R2 غير مربوطة" }, 500, request);
  }
  try {
    const built = await buildAndStoreMasterCatalog(env);
    await purgeMasterCatalogCache(env, request.url);
    recordAuditLog(env, ctx, "إعادة بناء كامل لبنك المنتجات", `${built ? built.length : 0} صنف`, verifiedUser.email, clientIP, "platform");
    return jsonResponse({ success: true, totalProducts: built ? built.length : 0, message: "تم إعادة بناء بنك المنتجات بالكامل" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "فشل إعادة البناء: " + err.message }, 500, request);
  }
}

// POST /api/admin/catalog/rebuild (مشرف)
async function routeAdminCatalogRebuild(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  if (!env.MY_BUCKET) {
    return jsonResponse({ success: false, message: "⚠️ سلة R2 (MY_BUCKET) غير مربوطة بهذا الـ Worker من إعدادات Cloudflare." }, 500, request);
  }

  let freshProducts = null;
  try {
    freshProducts = await buildAndStoreTenantCatalog(tenantId, env);
  } catch (buildErr) {
    return jsonResponse({ success: false, message: "⚠️ فشل جلب المنتجات من Firestore: " + buildErr.message }, 502, request);
  }

  if (freshProducts === null) {
    return jsonResponse({ success: false, message: "⚠️ تعذر بناء الكتالوج (لم يتم إرجاع بيانات من Firestore)." }, 502, request);
  }

  try {
    const cache = caches.default;
    const catalogUrl = new URL("/api/catalog", request.url);
    catalogUrl.searchParams.set("pharmacy", tenantId);
    await cache.delete(new Request(catalogUrl.toString()));
  } catch (cacheErr) {
    console.warn("Cache purge warning (non-fatal):", cacheErr);
  }
  await bumpCatalogVersion(tenantId, env);

  recordAuditLog(env, ctx, "إعادة بناء كتالوج R2", `${freshProducts.length} منتج`, verifiedUser.email, clientIP, tenantId);

  return jsonResponse({
    success: true,
    totalProducts: freshProducts.length,
    // حد CPU للووركر المجاني 10ms: فوق ~1500 صنف قد تظهر أخطاء.
    warning: freshProducts.length > CATALOG_SOFT_LIMIT ? `عدد منتجات صيدليتك (${freshProducts.length}) تجاوز الحد الموصى به (${CATALOG_SOFT_LIMIT}) على الخطة المجانية؛ قد يتباطأ الموقع أو تظهر أخطاء. أرشفي المنتجات غير المباعة أو رقّي خطة Workers.` : null,
    message: "تم توليد وحبس كتالوج R2 ومسح الكاش بنجاح! ⚡"
  }, 200, request);
}

// POST /api/admin/catalog/update-item (مشرف)
async function routeAdminCatalogUpdateItem(c) {
  const { request, env, ctx, tenantId, pharmacy } = c;
  const { isPlatformSuperAdmin } = c.admin;
  if (!env.MY_BUCKET) {
    return jsonResponse({ success: false, message: "سلة R2 غير مربوطة" }, 500, request);
  }
  try {
    const body = await request.json();
    const { productId, updates, upsert } = body;
    if (!productId || !updates || typeof updates !== "object") {
      return jsonResponse({ success: false, message: "بيانات الطلب غير مكتملة (productId, updates)" }, 400, request);
    }

    const purgeCatalogCache = async () => {
      try {
        const cache = caches.default;
        const catalogUrl = new URL("/api/catalog", request.url);
        catalogUrl.searchParams.set("pharmacy", tenantId);
        await cache.delete(new Request(catalogUrl.toString()));
      } catch (e) { /* غير حرج */ }
      await bumpCatalogVersion(tenantId, env);
    };

    // 🛡️ سقف سعري: سقف مطلق + سقف باقة الصيدلية
    if (updates.price !== undefined) {
      const newPrice = Number(updates.price);
      if (!Number.isFinite(newPrice) || newPrice < 0 || newPrice > ABSOLUTE_MAX_UNIT_PRICE) {
        return jsonResponse({ success: false, message: "السعر غير صالح (تجاوز الحد الأقصى المسموح)" }, 400, request);
      }
      const planCap = Number(pharmacy && pharmacy.maxPriceCap) || 150000;
      if (!isPlatformSuperAdmin && newPrice > planCap) {
        return jsonResponse({ success: false, message: `السعر يتجاوز الحد الأقصى المسموح بباقتكِ (${planCap.toLocaleString()} د.ع)` }, 400, request);
      }
    }
    const safeUpdates = { ...updates }; delete safeUpdates.id;

    const r2FileKey = `catalog_${tenantId}.json`;
    const existsInR2 = await env.MY_BUCKET.head(r2FileKey);
    if (!existsInR2) {
      const built = await buildAndStoreTenantCatalog(tenantId, env);
      await purgeCatalogCache();
      return jsonResponse({ success: true, rebuiltFull: true, totalProducts: built ? built.length : 0 }, 200, request);
    }

    let needsRebuild = false;
    let wasOutOfStock = false;
    let prevName = "";
    const result = await r2UpdateJson(env, r2FileKey, (catalogArr) => {
      if (!Array.isArray(catalogArr)) { needsRebuild = true; return null; }
      const idx = catalogArr.findIndex(p => String(p.id) === String(productId));
      if (idx === -1 && upsert === true) catalogArr.push({ ...safeUpdates, id: String(productId) });
      else if (idx === -1) { needsRebuild = true; return null; }
      else {
        const prev = catalogArr[idx];
        wasOutOfStock = Number(prev.stockQuantity) <= 0 || prev.inStock === false;
        prevName = prev.name || "";
        catalogArr[idx] = { ...prev, ...safeUpdates, id: prev.id };
      }
      return catalogArr;
    });
    if (needsRebuild) {
      const built = await buildAndStoreTenantCatalog(tenantId, env);
      await purgeCatalogCache();
      return jsonResponse({ success: true, rebuiltFull: true, totalProducts: built ? built.length : 0 }, 200, request);
    }
    if (!result.ok) {
      return jsonResponse({ success: false, message: "تعارض بتحديث الكتالوج، أعيدي المحاولة" }, 409, request);
    }

    await purgeCatalogCache();

    // 🔔 عاد المنتج للمخزون (كان نافداً): أبلغي مالك الصيدلية بالزبائن المنتظرين
    if (wasOutOfStock && safeUpdates.stockQuantity !== undefined && Number(safeUpdates.stockQuantity) > 0 && safeUpdates.inStock !== false) {
      ctx.waitUntil(notifyBackInStock(env, tenantId, pharmacy, String(productId), safeUpdates.name || prevName).catch(e => console.warn("back-in-stock notify failed:", e.message)));
    }

    return jsonResponse({ success: true, message: "تم تحديث الصنف مباشرة في R2 بلا أي قراءة من Firestore ⚡" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء التحديث السريع: " + err.message }, 500, request);
  }
}

// POST /api/admin/catalog/remove-items (مشرف)
async function routeAdminCatalogRemoveItems(c) {
  const { request, env, tenantId } = c;
  if (!env.MY_BUCKET) return jsonResponse({ success: false, message: "سلة R2 غير مربوطة" }, 500, request);
  try {
    const body = await request.json();
    const ids = Array.isArray(body.productIds) ? body.productIds.map(String) : [];
    if (!ids.length) return jsonResponse({ success: false, message: "productIds مطلوبة" }, 400, request);
    const r2FileKey = `catalog_${tenantId}.json`;
    if (!(await env.MY_BUCKET.head(r2FileKey))) {
      const built = await buildAndStoreTenantCatalog(tenantId, env);
      await bumpCatalogVersion(tenantId, env);
      return jsonResponse({ success: true, rebuiltFull: true, totalProducts: built ? built.length : 0 }, 200, request);
    }
    const idSet = new Set(ids);
    const rmRes = await r2UpdateJson(env, r2FileKey, (cur) => Array.isArray(cur) ? cur.filter(p => !idSet.has(String(p.id))) : null);
    if (!rmRes.ok) return jsonResponse({ success: false, message: "تعارض بتحديث الكتالوج، أعيدي المحاولة" }, 409, request);
    const arr = rmRes.value;
    await bumpCatalogVersion(tenantId, env);
    return jsonResponse({ success: true, totalProducts: arr.length }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء التحديث السريع: " + err.message }, 500, request);
  }
}

// POST /api/admin/images/delete (مشرف)
async function routeAdminImagesDelete(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser, isPlatformSuperAdmin } = c.admin;
  if (!env.MY_BUCKET) {
    return jsonResponse({ success: false, message: "سلة R2 غير مربوطة" }, 500, request);
  }
  try {
    const body = await request.json();
    const imageUrl = body.imageUrl || "";
    const match = imageUrl.match(/\/api\/images\/([^?]+)/);
    if (!match || !match[1]) {
      return jsonResponse({ success: false, message: "رابط الصورة غير صالح" }, 400, request);
    }
    let fileKey = "";
    try { fileKey = decodeURIComponent(match[1]); } catch (e) { return jsonResponse({ success: false, message: "رابط الصورة غير صالح" }, 400, request); }
    // 🔐 صور هذه الصيدلية فقط (والسوبر أدمن لأي صورة pharmacy_*)
    const ownPrefix = `pharmacy_${tenantId}_`;
    const validShape = /^pharmacy_[^\/\\?#]+\.(jpg|png|webp)$/.test(fileKey);
    if (!validShape || (!fileKey.startsWith(ownPrefix) && !isPlatformSuperAdmin)) {
      return jsonResponse({ success: false, message: "⚠️ لا يمكن حذف هذا الملف" }, 403, request);
    }
    await env.MY_BUCKET.delete(fileKey);
    recordAuditLog(env, ctx, "حذف صورة يتيمة", fileKey, verifiedUser.email, clientIP, tenantId);
    return jsonResponse({ success: true, message: "تم حذف الصورة من R2 بنجاح" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر حذف الصورة: " + err.message }, 500, request);
  }
}

// ================= ✨ قراءة بيانات المنتج من صورته (Anthropic Vision) =================
// المتغيرات: ANTHROPIC_API_KEY (سر، إلزامي لتفعيل الميزة) + AI_VISION_MODEL (اختياري، الافتراضي claude-haiku-5-5) + AI_DAILY_LIMIT (اختياري، افتراضي 60 صورة/يوم لكل صيدلية).
// لا يحفظ شيئاً: يعيد حقولاً مقترحة فقط، والمالكة تراجعها قبل الحفظ. كل نص يُنقّى ويُقصّ بحدود الطول.
const AI_IMAGE_MAX_BODY = 2400000;
const AI_PRODUCT_SYSTEM_PROMPT = "أنت مساعد لمتجر صيدلية. استخرج من صورة عبوة المنتج فقط ما هو مكتوب أو ظاهر بوضوح عليها. أعد كائن JSON واحداً بالمفاتيح: name (اسم المنتج كما على العبوة بالإنجليزية أو العربية)، brand (اسم الشركة/الماركة)، size (الحجم أو الوزن أو العدد مثل 50 مل)، categoryHint (نوع المنتج بكلمة أو كلمتين بالعربية)، description (وصف مختصر بالعربية من جملتين كحد أقصى مبني على ما كُتب على العبوة فقط)، ingredients (المكونات الظاهرة)، usage (طريقة الاستخدام إن كُتبت)، warnings (التحذيرات إن كُتبت)، ageRange (الفئة العمرية إن كُتبت). إن لم يظهر الحقل بوضوح اتركه نصاً فارغاً. لا تخترع معلومات طبية ولا أرقاماً ولا ادعاءات علاجية ولا تذكر سعراً. أعد JSON فقط بلا أي نص آخر.";

// POST /api/admin/ai/product-from-image (مشرف / موظف الكوزمتك)
async function routeAdminAiProductFromImage(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  if (!env.ANTHROPIC_API_KEY) {
    return jsonResponse({ success: false, message: "⚠️ ميزة قراءة الصورة غير مفعّلة بعد: أضيفي السر ANTHROPIC_API_KEY لإعدادات الووركر." }, 501, request);
  }
  const dailyLimit = Math.max(1, Number(env.AI_DAILY_LIMIT || 60));
  if (!memRateLimit(`ai:${tenantId}`, 30, 3600) || !(await checkRateLimitKV(env, `aid:${tenantId}`, dailyLimit, 86400))) {
    return jsonResponse({ success: false, message: "⚠️ بلغتِ الحد اليومي لقراءة الصور. أكملي البيانات يدوياً أو حاولي غداً." }, 429, request);
  }
  try {
    const raw = await request.text();
    if (raw.length > AI_IMAGE_MAX_BODY) return jsonResponse({ success: false, message: "الصورة كبيرة جداً" }, 413, request);
    let body = {};
    try { body = JSON.parse(raw || "{}"); } catch (e) { return jsonResponse({ success: false, message: "بيانات غير صالحة" }, 400, request); }
    const image = String((body && body.image) || "");
    if (image.length < 1000 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(image)) return jsonResponse({ success: false, message: "صورة غير صالحة" }, 400, request);
    const mediaType = ["image/jpeg", "image/png", "image/webp"].includes(body.mediaType) ? body.mediaType : "image/jpeg";

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: env.AI_VISION_MODEL || "claude-haiku-5-5",
        max_tokens: 800,
        system: AI_PRODUCT_SYSTEM_PROMPT,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          { type: "text", text: "اقرأ عبوة هذا المنتج وأعد JSON فقط." }
        ] }]
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn("AI vision HTTP", res.status, data && data.error && data.error.type);
      return jsonResponse({ success: false, message: "تعذر قراءة الصورة الآن، حاولي لاحقاً أو أكملي يدوياً." }, 502, request);
    }
    const text = (Array.isArray(data.content) ? data.content : []).filter(b => b && b.type === "text").map(b => b.text).join("");
    const m = text.match(/\{[\s\S]*\}/);
    let parsed = {};
    try { parsed = m ? JSON.parse(m[0]) : {}; } catch (e) { parsed = {}; }
    const fields = {
      name: dsText(parsed.name, 150), brand: dsText(parsed.brand, 60), size: dsText(parsed.size, 40), categoryHint: dsText(parsed.categoryHint, 60),
      description: dsText(parsed.description, 500), ingredients: dsText(parsed.ingredients, 400), usage: dsText(parsed.usage, 400),
      warnings: dsText(parsed.warnings, 300), ageRange: dsText(parsed.ageRange, 40)
    };
    if (!Object.values(fields).some(Boolean)) return jsonResponse({ success: false, message: "لم أتمكن من قراءة نص واضح على العبوة. جرّبي صورة أقرب وأوضح." }, 422, request);
    recordAuditLog(env, ctx, "قراءة منتج من صورته", fields.name || "—", verifiedUser.email, clientIP, tenantId);
    return jsonResponse({ success: true, fields }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر قراءة الصورة: " + err.message }, 500, request);
  }
}

// ================= 🌐 الدومينات الفرعية التلقائية (Cloudflare Pages) =================
// المتغيرات المطلوبة: CLOUDFLARE_API_TOKEN (سر) + CLOUDFLARE_ZONE_ID + CLOUDFLARE_ACCOUNT_ID + PAGES_PROJECT_NAME (+ PLATFORM_ROOT_DOMAIN).
// صلاحيات التوكن: Account→Cloudflare Pages→Edit، Zone→DNS→Edit.
const CF_ENV_KEYS = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID", "CLOUDFLARE_ACCOUNT_ID", "PAGES_PROJECT_NAME"];
const HOSTNAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

function missingCloudflareEnv(env) { return CF_ENV_KEYS.filter(k => !env[k]); }
function cloudflarePagesReady(env) { return missingCloudflareEnv(env).length === 0; }
function pagesHost(env) { return `${String(env.PAGES_PROJECT_NAME).replace(/\.pages\.dev$/i, "")}.pages.dev`; }

async function cfApi(env, method, path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: { "Authorization": `Bearer ${env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* رد غير JSON */ }
  return { status: res.status, data: data || { success: false, errors: [{ message: "رد غير صالح من Cloudflare" }] } };
}
function cfErrText(data) {
  return ((data && data.errors) || []).map(e => e.message).join("، ") || "خطأ غير معروف من Cloudflare";
}

const scopedTokenCache = new Map();
async function getScopedAccessToken(env, scope) {
  const now = Math.floor(Date.now() / 1000);
  const hit = scopedTokenCache.get(scope);
  if (hit && hit.exp > now + 60) return hit.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const jwt = await signJWT({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }, sa.private_key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
  });
  const data = await res.json();
  if (!data.access_token) throw new Error("تعذر الحصول على توكن Google");
  scopedTokenCache.set(scope, { token: data.access_token, exp: now + (data.expires_in || 3600) });
  return data.access_token;
}

// يضيف/يزيل دومين من "Authorized domains" بـFirebase Authentication. يرمي خطأ عند عدم كفاية الصلاحية.
async function updateFirebaseAuthorizedDomain(env, domain, add) {
  const token = await getScopedAccessToken(env, "https://www.googleapis.com/auth/cloud-platform");
  const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${FIREBASE_PROJECT_ID}/config`;
  const curRes = await fetch(base, { headers: { "Authorization": `Bearer ${token}` } });
  const cfg = await curRes.json();
  if (!curRes.ok) throw new Error((cfg && cfg.error && cfg.error.message) || "تعذر قراءة إعدادات تسجيل الدخول");
  const list = Array.isArray(cfg.authorizedDomains) ? cfg.authorizedDomains.slice() : [];
  const has = list.includes(domain);
  if (add && has) return "exists";
  if (!add && !has) return "absent";
  const next = add ? [...list, domain] : list.filter(d => d !== domain);
  const upRes = await fetch(`${base}?updateMask=authorizedDomains`, {
    method: "PATCH",
    headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ authorizedDomains: next })
  });
  const out = await upRes.json();
  if (!upRes.ok) throw new Error((out && out.error && out.error.message) || "تعذر تحديث الدومينات المسموحة");
  return add ? "added" : "removed";
}

// الخطوات الثلاث لدومين فرعي تابع لدومين المنصة. لا يرمي أخطاء: يرجع تقريراً.
async function provisionPagesSubdomain(env, domain) {
  const report = { pagesAdded: false, dnsReady: false, authDomain: "skipped", status: null, notes: [] };
  const accountPath = `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/pages/projects/${env.PAGES_PROJECT_NAME}/domains`;
  const host = pagesHost(env);

  // (1) إضافة الدومين لمشروع الموقع
  const add = await cfApi(env, "POST", accountPath, { name: domain });
  if (add.data.success) {
    report.pagesAdded = true;
    report.status = add.data.result && add.data.result.status || null;
  } else if (/already|exist/i.test(cfErrText(add.data))) {
    report.pagesAdded = true;
    const cur = await cfApi(env, "GET", `${accountPath}/${encodeURIComponent(domain)}`);
    report.status = cur.data.success && cur.data.result ? cur.data.result.status : null;
  } else {
    report.notes.push("⚠️ تعذر إضافة الدومين لمشروع الموقع: " + cfErrText(add.data));
    return report;
  }

  // (2) سجل DNS: CNAME مُوكَّل (proxied) نحو <المشروع>.pages.dev
  const found = await cfApi(env, "GET", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records?name=${encodeURIComponent(domain)}`);
  const rec = found.data.success && Array.isArray(found.data.result) ? found.data.result[0] : null;
  const want = { type: "CNAME", name: domain, content: host, proxied: true, ttl: 1 };
  if (!rec) {
    const made = await cfApi(env, "POST", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records`, want);
    if (made.data.success) report.dnsReady = true;
    else report.notes.push("⚠️ تعذر إنشاء سجل DNS: " + cfErrText(made.data));
  } else if (rec.type === "CNAME" && rec.content === host && rec.proxied) {
    report.dnsReady = true;
  } else if (rec.type === "CNAME") {
    const upd = await cfApi(env, "PATCH", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records/${rec.id}`, { type: "CNAME", content: host, proxied: true });
    if (upd.data.success) { report.dnsReady = true; report.notes.push("ℹ️ كان لهذا الاسم سجل CNAME آخر فصُحّح ليشير لمشروع الموقع."); }
    else report.notes.push("⚠️ تعذر تعديل سجل DNS الموجود: " + cfErrText(upd.data));
  } else {
    report.notes.push(`⚠️ يوجد سجل DNS من نوع ${rec.type} لنفس الاسم؛ احذفيه من Cloudflare ثم أعيدي الربط.`);
  }

  // (3) دومينات تسجيل الدخول المسموحة بـFirebase (محاولة تلقائية)
  if (env.FIREBASE_SERVICE_ACCOUNT) {
    try { report.authDomain = await updateFirebaseAuthorizedDomain(env, domain, true); }
    catch (e) { report.authDomain = "manual"; report.notes.push("ℹ️ أضيفي الدومين يدوياً بـFirebase → Authentication → Settings → Authorized domains (تعذرت الإضافة التلقائية: " + e.message + ")"); }
  }
  return report;
}

function describeProvisionReport(r) {
  const full = r.pagesAdded && r.dnsReady;
  const parts = [];
  if (full) {
    const waiting = r.status && r.status !== "active";
    parts.push(waiting
      ? `✅ أُضيف الدومين لمشروع الموقع وأُنشئ سجل DNS. الحالة: ${r.status} — يحتاج عادةً 1–5 دقائق لتفعيل شهادة الحماية (SSL) ثم يفتح الرابط.`
      : "✅ الدومين جاهز: أُضيف لمشروع الموقع وسجل DNS صحيح.");
    if (r.authDomain === "added" || r.authDomain === "exists") parts.push("✅ أُضيف لدومينات تسجيل الدخول المسموحة بـFirebase.");
  }
  parts.push(...r.notes);
  return parts.join(" ");
}

// POST /api/admin/domains/link (مشرف)
async function routeAdminDomainsLink(c) {
  const { request, env, ctx, clientIP } = c;
  const { verifiedUser, isPlatformSuperAdmin } = c.admin;
  if (!isPlatformSuperAdmin) {
    return jsonResponse({ success: false, message: "⚠️ ربط الدومينات متاح للمشرف العام للمنصة فقط" }, 403, request);
  }
  try {
    const body = await request.json();
    const domain = (body.domain || "").toLowerCase().trim();
    const targetTenantId = (body.tenantId || "").toLowerCase().trim();
    const domainType = body.domainType || "custom";
    if (!domain || !targetTenantId) {
      return jsonResponse({ success: false, message: "الدومين ومعرّف الصيدلية مطلوبان" }, 400, request);
    }
    if (!HOSTNAME_RE.test(domain) || domain.length > 253) {
      return jsonResponse({ success: false, message: "صيغة الدومين غير صحيحة (مثال: rose.yourdomain.com)" }, 400, request);
    }
    const isPlatformManaged = domainType === "platform_subdomain" || domainType === "free_subdomain";
    const root = String(env.PLATFORM_ROOT_DOMAIN || "").toLowerCase().trim();
    if (isPlatformManaged && root && !domain.endsWith("." + root)) {
      return jsonResponse({ success: false, message: `الدومين الفرعي يجب أن ينتهي بـ .${root}` }, 400, request);
    }

    await firestoreAdminRequest("PATCH", `system/custom_domains/domains/${domain}`, env, toFirestoreFields({
      tenantId: targetTenantId,
      domainType,
      linkedAt: new Date(),
      linkedBy: verifiedUser.email
    }));
    domainLookupCache.delete(domain);

    let dnsAutoLinked = false;
    let dnsMessage = "";
    let report = null;

    if (isPlatformManaged) {
      if (!cloudflarePagesReady(env)) {
        dnsMessage = "⚠️ حُفظ الربط لكن الإضافة التلقائية غير مفعّلة: ينقص بالووركر " + missingCloudflareEnv(env).join("، ") + ". يمكنك إضافة الدومين يدوياً بمشروع الموقع (Custom domains) مع سجل CNAME نحو " + (env.PAGES_PROJECT_NAME ? pagesHost(env) : "<اسم-المشروع>.pages.dev");
      } else {
        report = await provisionPagesSubdomain(env, domain);
        dnsAutoLinked = report.pagesAdded && report.dnsReady;
        dnsMessage = describeProvisionReport(report);
      }
    } else {
      dnsMessage = "ℹ️ دومين خارجي: أضيفيه يدوياً بمشروع الموقع (Cloudflare → Pages → Custom domains)، وأنشئي عند مزوّد الدومين سجل CNAME نحو " + (env.PAGES_PROJECT_NAME ? pagesHost(env) : "<اسم-المشروع>.pages.dev") + "، وأضيفيه بـFirebase → Authorized domains.";
    }

    recordAuditLog(
      env, ctx,
      "ربط دومين",
      `${domain} → ${targetTenantId} (${domainType}) | تلقائي: ${dnsAutoLinked ? "نعم" : "يحتاج تدخل يدوي"}`,
      verifiedUser.email, clientIP, targetTenantId
    );

    return jsonResponse({
      success: true,
      domain,
      tenantId: targetTenantId,
      dnsAutoLinked,
      dnsMessage,
      status: report ? report.status : null,
      message: "تم حفظ ربط الدومين بنجاح ✓"
    }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء ربط الدومين: " + err.message }, 500, request);
  }
}

// GET /api/admin/domains/status?domain=... (مشرف)
async function routeAdminDomainsStatus(c) {
  const { request, env, url } = c;
  const { isPlatformSuperAdmin } = c.admin;
  if (!isPlatformSuperAdmin) return jsonResponse({ success: false, message: "⚠️ متاح للمشرف العام للمنصة فقط" }, 403, request);
  const domain = (url.searchParams.get("domain") || "").toLowerCase().trim();
  if (!HOSTNAME_RE.test(domain)) return jsonResponse({ success: false, message: "دومين غير صالح" }, 400, request);
  if (!cloudflarePagesReady(env)) {
    return jsonResponse({ success: false, message: "الفحص التلقائي غير مفعّل: ينقص بالووركر " + missingCloudflareEnv(env).join("، ") }, 200, request);
  }
  try {
    const dom = await cfApi(env, "GET", `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/pages/projects/${env.PAGES_PROJECT_NAME}/domains/${encodeURIComponent(domain)}`);
    const dns = await cfApi(env, "GET", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records?name=${encodeURIComponent(domain)}`);
    const rec = dns.data.success && Array.isArray(dns.data.result) ? dns.data.result[0] : null;
    const pagesStatus = dom.data.success && dom.data.result ? dom.data.result.status : null;
    const dnsOk = !!(rec && rec.type === "CNAME" && rec.content === pagesHost(env));
    const active = pagesStatus === "active" && dnsOk;
    return jsonResponse({
      success: true, domain, pagesStatus, dnsOk, active,
      message: active ? "✅ الدومين فعّال ويعمل."
        : !dom.data.success ? "⚠️ الدومين غير مضاف لمشروع الموقع (أعيدي الربط)."
        : !dnsOk ? "⚠️ سجل DNS غير صحيح أو ناقص (أعيدي الربط)."
        : `⏳ الحالة: ${pagesStatus || "قيد التفعيل"} — انتظري بضع دقائق (شهادة SSL) ثم أعيدي الفحص.`
    }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر فحص الدومين: " + err.message }, 500, request);
  }
}

// POST /api/admin/domains/unlink (مشرف)
async function routeAdminDomainsUnlink(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser, isPlatformSuperAdmin } = c.admin;
  if (!isPlatformSuperAdmin) return jsonResponse({ success: false, message: "⚠️ متاح للمشرف العام للمنصة فقط" }, 403, request);
  try {
    const body = await request.json();
    const domain = (body.domain || "").toLowerCase().trim();
    if (!HOSTNAME_RE.test(domain)) return jsonResponse({ success: false, message: "دومين غير صالح" }, 400, request);

    const accessToken = await getAdminAccessToken(env);
    await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/system/custom_domains/domains/${encodeURIComponent(domain)}`, {
      method: "DELETE", headers: { "Authorization": `Bearer ${accessToken}` }
    });
    domainLookupCache.delete(domain);

    const notes = [];
    if (cloudflarePagesReady(env)) {
      const del = await cfApi(env, "DELETE", `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/pages/projects/${env.PAGES_PROJECT_NAME}/domains/${encodeURIComponent(domain)}`);
      if (!del.data.success && !/not found|does not exist/i.test(cfErrText(del.data))) notes.push("⚠️ تعذر حذف الدومين من مشروع الموقع: " + cfErrText(del.data));
      const found = await cfApi(env, "GET", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records?name=${encodeURIComponent(domain)}`);
      const rec = found.data.success && Array.isArray(found.data.result) ? found.data.result[0] : null;
      if (rec && rec.type === "CNAME" && rec.content === pagesHost(env)) {
        await cfApi(env, "DELETE", `/zones/${env.CLOUDFLARE_ZONE_ID}/dns_records/${rec.id}`);
      } else if (rec) {
        notes.push("ℹ️ تُرك سجل DNS الموجود لأنه لا يشير لمشروع الموقع.");
      }
    } else {
      notes.push("ℹ️ حُذف الربط فقط. احذفي الدومين يدوياً من Pages وسجل DNS من Cloudflare.");
    }
    if (env.FIREBASE_SERVICE_ACCOUNT) {
      try { await updateFirebaseAuthorizedDomain(env, domain, false); } catch (e) { notes.push("ℹ️ احذفي الدومين يدوياً من Firebase → Authorized domains (إن رغبتِ)."); }
    }
    recordAuditLog(env, ctx, "فصل دومين", domain, verifiedUser.email, clientIP, tenantId || "platform");
    return jsonResponse({ success: true, message: ["تم فصل الدومين ✓", ...notes].join(" ") }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "خطأ أثناء فصل الدومين: " + err.message }, 500, request);
  }
}

// GET /api/admin/logs (مشرف)
async function routeAdminLogs(c) {
  const { request, env, url, tenantId } = c;
  const { isPlatformSuperAdmin } = c.admin;
  const requestedTenant = (url.searchParams.get("tenant") || "").toLowerCase().trim();
  const tenantFilter = isPlatformSuperAdmin ? (requestedTenant || null) : tenantId;
  const scopedLogs = await readAuditLogs(env, tenantFilter);
  return jsonResponse({ success: true, logs: scopedLogs }, 200, request);
}

// GET /api/admin/error-logs (مشرف)
async function routeAdminErrorLogs(c) {
  const { request, env } = c;
  if (!c.admin.isPlatformSuperAdmin) {
    return jsonResponse({ success: false, message: "⚠️ متاح للمشرف العام للمنصة فقط" }, 403, request);
  }
  if (!env.ERROR_LOG_KV) {
    return jsonResponse({ success: true, logs: [], message: "ℹ️ ERROR_LOG_KV غير مربوطة بعد بإعدادات الـWorker." }, 200, request);
  }
  try {
    const list = await env.ERROR_LOG_KV.list({ prefix: "err:", limit: 100 });
    const entries = await Promise.all(
      list.keys.map(async k => {
        const raw = await env.ERROR_LOG_KV.get(k.name);
        try { return JSON.parse(raw); } catch (e) { return null; }
      })
    );
    const logs = entries.filter(Boolean).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return jsonResponse({ success: true, logs }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر جلب سجل الأخطاء: " + err.message }, 500, request);
  }
}

// GET /api/admin/catalog/diagnose (مشرف)
async function routeAdminCatalogDiagnose(c) {
  const { request, env, url, tenantId } = c;
  const productId = url.searchParams.get("productId") || "";
  const diagnosis = {
    success: true,
    tenantId,
    myBucketBound: !!env.MY_BUCKET,
    firebaseServiceAccountConfigured: !!env.FIREBASE_SERVICE_ACCOUNT,
    errorLogKvBound: !!env.ERROR_LOG_KV,
    auditLogKvBound: !!getAuditKV(env),
    rateLimitKvBound: !!env.RATE_LIMIT_KV,
    pinPepperConfigured: !!env.PIN_PEPPER,
    turnstileConfigured: !!env.TURNSTILE_SECRET,
    aiProductReadConfigured: !!env.ANTHROPIC_API_KEY,
    requireSecurityMode: env.REQUIRE_SECURITY === "1",
    workersPaidFlag: env.WORKERS_PAID === "1",
    lazyDailyRebuild: env.LAZY_DAILY_REBUILD === "1"
  };

  if (productId) {
    const firestoreDoc = await fetchFirestoreDoc(`pharmacies/${tenantId}/products/${productId}`);
    diagnosis.priceInFirestore = firestoreDoc ? firestoreDoc.price : null;
    diagnosis.productNameInFirestore = firestoreDoc ? firestoreDoc.name : null;

    if (env.MY_BUCKET) {
      const r2Obj = await env.MY_BUCKET.get(`catalog_${tenantId}.json`);
      if (r2Obj) {
        const arr = JSON.parse(await r2Obj.text());
        const found = arr.find(p => String(p.id) === String(productId));
        diagnosis.priceInR2Catalog = found ? found.price : "⚠️ غير موجود بملف R2 إطلاقاً";
      } else {
        diagnosis.priceInR2Catalog = "⚠️ لا يوجد ملف كتالوج R2 لهذه الصيدلية بعد";
      }
    }

    const cache = caches.default;
    const catalogUrl = new URL("/api/catalog", request.url);
    catalogUrl.searchParams.set("pharmacy", tenantId);
    const cachedRes = await cache.match(new Request(catalogUrl.toString()));
    if (cachedRes) {
      const cachedArr = await cachedRes.clone().json().catch(() => []);
      const foundCached = Array.isArray(cachedArr) ? cachedArr.find(p => String(p.id) === String(productId)) : null;
      diagnosis.priceInEdgeCacheRightNow = foundCached ? foundCached.price : "⚠️ غير موجود بالنسخة المخزَّنة على الحافة";
    } else {
      diagnosis.priceInEdgeCacheRightNow = "✅ لا توجد نسخة مخزَّنة حالياً على الحافة (سيُجلب طازجاً بالطلب القادم)";
    }

    const pharmacyDoc = await fetchFirestoreDoc(`pharmacies/${tenantId}`);
    diagnosis.catalogUpdatedAtSignal = pharmacyDoc ? (pharmacyDoc.catalogUpdatedAt || "❌ لم يُكتب أي طابع زمني بعد") : null;
  } else {
    diagnosis.message = "أضيفي ?productId=xxx لرابط هذا الطلب لفحص منتج محدد";
  }

  return jsonResponse(diagnosis, 200, request);
}

// POST /api/admin/telegram/send-report (مشرف)
async function routeAdminTelegramSendReport(c) {
  const { request, env, ctx, clientIP, tenantId, pharmacy } = c;
  const { verifiedUser } = c.admin;
  const body = await request.json();
  const { csvData, filename, caption } = body;
  const teleConfig = pharmacy?.telegramConfig || {};
  // 🔐 التوكن والمحادثة من إعدادات السيرفر فقط
  const botToken = teleConfig.botToken || env.DEFAULT_BOT_TOKEN;
  const chatId = teleConfig.chatId || env.DEFAULT_CHAT_ID;

  if (!csvData || !botToken || !chatId) {
    return jsonResponse({ success: false, message: "بيانات التقرير أو إعدادات التيليجرام غير مكتملة" }, 400, request);
  }

  const dateStr = new Date().toISOString().split("T")[0];
  const cleanFileName = filename || `Sales_Report_${tenantId}_${dateStr}.csv`;
  const formData = new FormData();
  formData.append("chat_id", chatId);
  const blob = new Blob(["\uFEFF" + csvData], { type: "text/csv;charset=utf-8;" });
  formData.append("document", blob, cleanFileName);
  formData.append("caption", caption || `📊 Sales Report - ${escapeTgMarkdown(pharmacy?.name || tenantId)}`);
  formData.append("parse_mode", "Markdown");

  const teleRes = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
    method: "POST",
    body: formData
  });

  const teleData = await teleRes.json();
  if (teleData.ok) {
    recordAuditLog(env, ctx, "تصدير إكسل تلغرام", `ملف: ${cleanFileName}`, verifiedUser.email, clientIP, tenantId);
    return jsonResponse({ success: true, message: "تم إرسال ملف الإكسل بنجاح إلى التلغرام! ✈️📊" }, 200, request);
  } else {
    return jsonResponse({ success: false, message: teleData.description || "فشل إرسال الملف لبوت التلغرام" }, 400, request);
  }
}

// بوابة المشرف: تتحقق من التوكن (إيميل موثَّق) ثم من صلاحية المشرف العام/مالك الصيدلية/الطاقم.
async function authorizeAdminRequest(c) {
  const { request, env, path, tenantId, pharmacy } = c;
  const verifiedUser = await verifyAuthToken(request);
  if (!verifiedUser) return jsonResponse({ success: false, message: "⚠️ غير مصرح: يرجى تسجيل الدخول أولاً" }, 401, request);

  // 🛡️ لا نعتمد على إيميل غير موثَّق لمنح صلاحيات إدارية
  const requesterEmail = verifiedUser.emailVerified ? (verifiedUser.email || "").toLowerCase().trim() : "";
  const isPlatformSuperAdmin = requesterEmail === SUPER_ADMIN_EMAIL.toLowerCase().trim();
  const isTenantOwner = !!(pharmacy && pharmacy.adminEmail && requesterEmail === String(pharmacy.adminEmail).toLowerCase().trim());

  let isAuthorizedStaff = false;   // أونر (موظف برتبة owner/manager/admin)
  let isCosmeticsStaff = false;    // موظف الكوزمتك
  if (!isPlatformSuperAdmin && !isTenantOwner && requesterEmail) {
    const staffRole = await readStaffRole(env, tenantId, requesterEmail);
    isAuthorizedStaff = staffRole === "owner";
    isCosmeticsStaff = staffRole === "cosmetics";
  }

  if (!isPlatformSuperAdmin && !isTenantOwner && !isAuthorizedStaff && !isCosmeticsStaff) {
    return jsonResponse({ success: false, message: "⚠️ غير مصرح: حسابك غير مرتبط بإدارة هذه الصيدلية أو صلاحية دورك لا تشمل هذه الخدمة" }, 403, request);
  }
  // 🔑 موظف الكوزمتك: تعديل/إضافة المنتجات فقط
  if (isCosmeticsStaff && !COSMETICS_ALLOWED_ADMIN_ROUTES.has(path)) {
    return jsonResponse({ success: false, message: "⚠️ غير مصرح: صلاحية دورك (موظف الكوزمتك) لا تسمح بهذه العملية" }, 403, request);
  }

  // 🗂️ إدارة بنك المنتجات المشترك: المشرف العام للمنصة فقط
  const canManageMasterCatalog = isPlatformSuperAdmin;
  const masterDenied = () => jsonResponse({ success: false, message: "⚠️ إدارة بنك المنتجات متاحة لمشرف المنصة فقط" }, 403, request);
  return { verifiedUser, requesterEmail, isPlatformSuperAdmin, isTenantOwner, isAuthorizedStaff, isCosmeticsStaff, canManageMasterCatalog, masterDenied };
}

const EDGE_ROUTES = [
  { path: "/api/catalog", method: "GET", handler: routeCatalog },
  { path: "/api/storefront", method: "GET", handler: routeStorefront },
  { path: "/api/master-catalog", method: "GET", handler: routeMasterCatalog },
  { path: "/api/theme", method: "GET", handler: routeTheme },
  { path: "/api/manifest", method: "GET", handler: routeManifest },
];

const PUBLIC_ROUTES = [
  { path: "/api/health", method: null, handler: routeHealth },
  { path: "/api/tenant/lookup-by-domain", method: null, handler: routeTenantLookupByDomain },
  { path: "/api/domains/check-dns", method: "GET", handler: routeDomainsCheckDns },
  { path: "/api/upload", method: "POST", handler: routeUpload },
  { path: "/api/coupons/validate", method: "POST", handler: routeCouponsValidate },
  { path: "/api/auth/phone-register", method: "POST", handler: routeAuthPhoneRegister },
  { path: "/api/auth/phone-login", method: "POST", handler: routeAuthPhoneLogin },
  { path: "/api/orders", method: "POST", handler: routeOrders },
  { path: "/api/orders/cancel", method: "POST", handler: routeOrdersCancel },
  { path: "/api/stock-alerts", method: "POST", handler: routeStockAlertSubscribe },
];

const ADMIN_ROUTES = [
  { path: "/api/admin/orders/status", method: "POST", handler: routeAdminOrdersStatus },
  { path: "/api/admin/look/save", method: "POST", handler: routeAdminLookSave },
  { path: "/api/admin/design", method: "GET", handler: routeAdminDesignGet },
  { path: "/api/admin/design/draft", method: "POST", handler: routeAdminDesignSaveDraft },
  { path: "/api/admin/design/publish", method: "POST", handler: routeAdminDesignPublish },
  { path: "/api/admin/design/history", method: "GET", handler: routeAdminDesignHistory },
  { path: "/api/admin/design/restore", method: "POST", handler: routeAdminDesignRestore },
  { path: "/api/admin/design/reset-draft", method: "POST", handler: routeAdminDesignResetDraft },
  { path: "/api/admin/storefront/rebuild", method: "POST", handler: routeAdminStorefrontRebuild },
  { path: "/api/admin/theme/rebuild", method: "POST", handler: routeAdminThemeRebuild },
  { path: "/api/admin/master-catalog/can-manage", method: "GET", handler: routeAdminMasterCatalogCanManage },
  { path: "/api/admin/platform-config", method: "GET", handler: routeAdminPlatformConfig },
  { path: "/api/admin/payment-info", method: "GET", handler: routeAdminPaymentInfo },
  { path: "/api/admin/master-catalog/upsert-item", method: "POST", handler: routeAdminMasterCatalogUpsertItem },
  { path: "/api/admin/master-catalog/bulk-upsert", method: "POST", handler: routeAdminMasterCatalogBulkUpsert },
  { path: "/api/admin/master-catalog/bulk-delete", method: "POST", handler: routeAdminMasterCatalogBulkDelete },
  { path: "/api/admin/master-catalog/delete-item", method: "POST", handler: routeAdminMasterCatalogDeleteItem },
  { path: "/api/admin/master-catalog/rebuild", method: "POST", handler: routeAdminMasterCatalogRebuild },
  { path: "/api/admin/catalog/rebuild", method: "POST", handler: routeAdminCatalogRebuild },
  { path: "/api/admin/catalog/update-item", method: "POST", handler: routeAdminCatalogUpdateItem },
  { path: "/api/admin/catalog/remove-items", method: "POST", handler: routeAdminCatalogRemoveItems },
  { path: "/api/admin/images/delete", method: "POST", handler: routeAdminImagesDelete },
  { path: "/api/admin/ai/product-from-image", method: "POST", handler: routeAdminAiProductFromImage },
  { path: "/api/admin/domains/link", method: "POST", handler: routeAdminDomainsLink },
  { path: "/api/admin/domains/status", method: "GET", handler: routeAdminDomainsStatus },
  { path: "/api/admin/domains/unlink", method: "POST", handler: routeAdminDomainsUnlink },
  { path: "/api/admin/logs", method: "GET", handler: routeAdminLogs },
  { path: "/api/admin/error-logs", method: "GET", handler: routeAdminErrorLogs },
  { path: "/api/admin/catalog/diagnose", method: "GET", handler: routeAdminCatalogDiagnose },
  { path: "/api/admin/telegram/send-report", method: "POST", handler: routeAdminTelegramSendReport },
];

function findRoute(table, c) {
  for (const r of table) if (r.path === c.path && (!r.method || r.method === c.method)) return r.handler;
  return null;
}

async function dispatchAdminRoutes(c) {
  const gate = await authorizeAdminRequest(c);
  if (gate instanceof Response) return gate;
  c.admin = gate;
  const handler = findRoute(ADMIN_ROUTES, c);
  return handler ? await handler(c) : null;
}

// ================= 6. معالج الطلبات الرئيسي (توجيه فقط) =================
async function handleRequest(request, env, ctx) {
    GLOBAL_ENV = env;
    const method = request.method;
    const url = new URL(request.url);
    const path = url.pathname;
    const clientIP = getClientIP(request);
    const c = { request, env, ctx, method, url, path, clientIP, tenantId: null, pharmacy: null, admin: null };

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }
    if (path.startsWith("/api/images/") && method === "GET") return await routeImage(c);

    // مسارات القراءة المخزَّنة لا تحتاج KV لتحديد المعدل (تُخدَّم من الكاش/R2 بتكلفة شبه معدومة).
    const isCacheableRead = method === "GET" && (
      path === "/api/catalog" || path === "/api/master-catalog" || path === "/api/theme" || path === "/api/health" || path === "/api/storefront" || path === "/api/manifest"
    );

    if (!isCacheableRead && !memRateLimit(`ip:${clientIP}`, 160, 60)) {
      return jsonResponse({
        success: false,
        message: "تم تجاوز معدل الطلبات المسموح، يرجى الانتظار لحظة."
      }, 429, request);
    }

    // 🌐 STRICT_TENANTS=1: القطن صيدلية كأي صيدلية. مسارات المنصة والنظام لا تخص صيدلية بعينها.
    const STRICT = env.STRICT_TENANTS === "1" || env.STRICT_TENANTS === "true";
    const isPublicSystemRoute = path === "/api/health" || path === "/api/tenant/lookup-by-domain" || path === "/api/domains/check-dns" || path === "/api/theme";
    const isPlatformAdminRoute =
      path.startsWith("/api/admin/master-catalog/") ||
      path.startsWith("/api/admin/domains/") ||
      path === "/api/admin/platform-config" ||
      path === "/api/admin/error-logs";

    let tenantId = extractTenantId(request, STRICT);
    if (!tenantId && (isPublicSystemRoute || isPlatformAdminRoute || path === "/api/master-catalog")) tenantId = DEFAULT_TENANT_ID; // قيمة داخلية فقط
    if (!tenantId) {
      return jsonResponse({ success: false, error: "tenant_required", message: "لم يُحدَّد متجر لهذا الطلب." }, 404, request);
    }

    // حماية من حقن مسارات Firestore عبر معرّف الصيدلية
    if (!/^[a-z0-9_-]{1,100}$/.test(tenantId)) {
      return jsonResponse({ success: false, message: "معرّف الصيدلية غير صالح" }, 400, request);
    }
    c.tenantId = tenantId;

    // مسارات القراءة المخزَّنة (قبل التحقق من الصيدلية): كتالوج، لقطة المتجر، بنك المنتجات، الثيم
    const edgeHandler = findRoute(EDGE_ROUTES, c);
    if (edgeHandler) {
      // بنك المنتجات المركزي عام، وما عداه يتطلب صيدلية موجودة فعلاً
      if (path !== "/api/master-catalog") {
        const exists = await tenantExistsCached(env, tenantId, clientIP);
        if (exists === "throttled") {
          return jsonResponse({ success: false, message: "طلبات كثيرة، يرجى المحاولة بعد قليل." }, 429, request);
        }
        if (!exists) {
          return jsonResponse({
            success: false,
            error: "tenant_not_found",
            message: `النطاق الفرعي أو الصيدلية (${tenantId}) غير مسجلة في المنصة.`
          }, 404, request);
        }
      }
      return await edgeHandler(c);
    }

    // مسارات المنصة (بنك المنتجات/الدومينات/الإعدادات/سجل الأخطاء) لا تحتاج صيدلية معرَّفة.
    let pharmacy = null;
    if (!isPublicSystemRoute && !isPlatformAdminRoute) {
      pharmacy = await fetchFullPharmacyDataCached(tenantId, env);

      if (!pharmacy && tenantId !== DEFAULT_TENANT_ID) {
        return jsonResponse({
          success: false,
          error: "tenant_not_found",
          message: `النطاق الفرعي أو الصيدلية (${tenantId}) غير مسجلة في المنصة.`
        }, 404, request);
      }

      if (!pharmacy && tenantId === DEFAULT_TENANT_ID) {
        pharmacy = {
          id: DEFAULT_TENANT_ID,
          name: "صيدلية القطن",
          isActive: true,
          subscriptionExpiry: "2099-12-31",
          telegramConfig: {
            botToken: env.DEFAULT_BOT_TOKEN || "",
            chatId: env.DEFAULT_CHAT_ID || "",
            enabled: !!(env.DEFAULT_BOT_TOKEN && env.DEFAULT_CHAT_ID)
          }
        };
      }

      const isSuspended = pharmacy.isActive === false;
      const todayStr = iraqTodayStr();
      const isExpired = pharmacy.subscriptionExpiry && pharmacy.subscriptionExpiry < todayStr;

      if ((isSuspended || isExpired) && (path === "/api/orders" || path === "/api/coupons/validate")) {
        return jsonResponse({
          success: false,
          error: "tenant_suspended",
          message: isSuspended ? "تم إيقاف هذا المتجر مؤقتاً." : "انتهت فترة اشتراك هذا المتجر، يرجى التجديد."
        }, 403, request);
      }
    }
    c.pharmacy = pharmacy;

    try {
      const publicHandler = findRoute(PUBLIC_ROUTES, c);
      if (publicHandler) {
        const result = await publicHandler(c);
        if (result) return result;
      }
      if (path.startsWith("/api/admin/")) {
        const result = await dispatchAdminRoutes(c);
        if (result) return result;
      }
      return jsonResponse({ success: false, message: "API Route Not Found" }, 404, request);
    } catch (err) {
      console.error("Worker Execution Error:", err);
      let tenantIdForLog = "unknown";
      try { tenantIdForLog = extractTenantId(request); } catch (e) { /* تجاهل */ }
      ctx.waitUntil(logErrorToKV(env, tenantIdForLog, err, `route:${new URL(request.url).pathname}`));
      alertOwner(env, ctx, `خطأ بمسار ${new URL(request.url).pathname} (${tenantIdForLog}): ${err.message}`);
      return jsonResponse({ success: false, error: err.message }, 500, request);
    }
}
