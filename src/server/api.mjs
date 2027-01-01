import { atomic, audit } from "./database.mjs";
import { ApiError, readBody, text } from "./validation.mjs";
import { cookieToken, createUser, currentUser, digest, limit, login, sessionCookie, treasurer } from "./auth.mjs";
import { createEntry, createObligation, requestPayment, state, transition } from "./finance.mjs";
import { checkout, notify } from "./midtrans.mjs";

export function createHandler(db) {
  return async function handle(request) {
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Cookie" };
    const reply = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { ...headers, ...extra } });
    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
      if (!["GET", "POST"].includes(request.method)) throw new ApiError(405, "Metode tidak didukung.");
      const appOrigin = process.env.APP_ORIGIN;
      if (process.env.NODE_ENV === "production" && !appOrigin) throw new ApiError(503, "Alamat aplikasi belum dikonfigurasi.");
      const secure = process.env.COOKIE_SECURE === "true" || appOrigin?.startsWith("https:") || url.protocol === "https:";
      if (request.method === "POST") {
        if (path === "payments/midtrans/notification") return reply(await notify(db, await readBody(request)));
        const origin = appOrigin || url.origin;
        if (request.headers.get("origin") !== origin) throw new ApiError(403, "Asal permintaan tidak diizinkan.");
        const input = await readBody(request);
        if (path === "auth/login") {
          const token = await login(db, input);
          return reply({ ok: true }, 200, { "Set-Cookie": sessionCookie(token, secure) });
        }
        const user = currentUser(db, request);
        limit(db, `write:${user.id}`, 120, 60000);
        if (path === "payments/checkout") return reply(await checkout(db,user,input.id));
        if (path === "auth/logout") {
          db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(cookieToken(request)));
          return reply({ ok: true }, 200, { "Set-Cookie": sessionCookie("", secure, true) });
        }
        if (path === "transactions") return reply(createEntry(db, user, input), 201);
        if (path === "obligations") return reply(createObligation(db, user, input), 201);
        if (path === "payments") return reply(requestPayment(db, user, input));
        const match = path.match(/^transactions\/(\d+)\/(confirm|reject|reverse)$/);
        if (match) return reply(transition(db, user, Number(match[1]), match[2], input));
        if (path === "categories") {
          treasurer(user);
          const name = text(input.name, "Kategori", 2, 60);
          if (!["Pemasukan", "Pengeluaran"].includes(input.type)) throw new ApiError(422, "Jenis kategori tidak valid.");
          return reply(atomic(db, () => {
            if (db.prepare("SELECT id FROM categories WHERE name = ? AND type = ?").get(name, input.type)) throw new ApiError(409, "Kategori sudah ada.");
            const result = db.prepare("INSERT INTO categories (name, type) VALUES (?, ?)").run(name, input.type);
            audit(db, user.id, "category.create", null, { name, type: input.type });
            return { id: Number(result.lastInsertRowid) };
          }), 201);
        }
        if (path === "users") {
          treasurer(user);
          // Web enrollment creates residents only; treasurers are provisioned locally.
          const resident = await createUser(db, { ...input, role: "Warga" });
          audit(db, user.id, "resident.create", null, { userId: resident.id, name: resident.name });
          return reply({ id: resident.id }, 201);
        }
        throw new ApiError(404, "Endpoint tidak ditemukan.");
      }
      const user = currentUser(db, request);
      limit(db, `read:${user.id}`, 300, 60000);
      if (path === "state") return reply(state(db, user));
      throw new ApiError(404, "Endpoint tidak ditemukan.");
    } catch (error) {
      if (error instanceof ApiError) return reply({ error: error.message }, error.status);
      console.error("KasDesa API failure:", error instanceof Error ? error.name : "UnknownError");
      return reply({ error: "Server gagal memproses permintaan. Coba lagi." }, 500);
    }
  };
}
