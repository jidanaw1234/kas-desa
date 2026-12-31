import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ApiError, text } from "./validation.mjs";

const scrypt = promisify(scryptCallback);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const digest = value => createHash("sha256").update(value).digest("hex");

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64, options);
  return `${salt}:${key.toString("hex")}`;
}

export async function checkPassword(password, hash) {
  const [salt, expected] = hash.split(":");
  const key = await scrypt(password, salt, 64, options);
  const stored = Buffer.from(expected, "hex");
  return stored.length === key.length && timingSafeEqual(stored, key);
}

export async function createUser(db, input) {
  const username = text(input.username, "Nama pengguna", 3, 40).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(username)) throw new ApiError(422, "Nama pengguna hanya boleh memakai huruf, angka, titik, garis bawah, atau tanda minus.");
  const name = text(input.name, "Nama", 2, 100);
  if (typeof input.password !== "string" || input.password.length < 12 || input.password.length > 128) throw new ApiError(422, "Kata sandi harus 12–128 karakter.");
  if (!["Warga", "Bendahara"].includes(input.role)) throw new ApiError(422, "Peran tidak valid.");
  const hash = await hashPassword(input.password);
  try {
    const result = db.prepare("INSERT INTO users (username, name, password_hash, role) VALUES (?, ?, ?, ?)").run(username, name, hash, input.role);
    return { id: Number(result.lastInsertRowid), username, name, role: input.role };
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint")) throw new ApiError(409, "Nama pengguna sudah terdaftar.");
    throw error;
  }
}

export function cookieToken(request) {
  return (request.headers.get("cookie") || "").split(";").map(p => p.trim()).find(p => p.startsWith("kas_session="))?.slice(12) || "";
}

export function currentUser(db, request) {
  const token = cookieToken(request);
  if (!/^[a-f0-9]{64}$/.test(token)) throw new ApiError(401, "Silakan masuk terlebih dahulu.");
  const user = db.prepare(`SELECT u.id, u.username, u.name, u.role FROM users u
    JOIN sessions s ON s.user_id = u.id WHERE s.token_hash = ? AND s.expires_at > ?`).get(digest(token), Date.now());
  if (!user) throw new ApiError(401, "Sesi berakhir. Silakan masuk kembali.");
  return user;
}

export function treasurer(user) {
  if (user.role !== "Bendahara") throw new ApiError(403, "Akses ini hanya untuk bendahara.");
}

export function limit(db, key, max, windowMs = 900000) {
  const now = Date.now();
  db.prepare("DELETE FROM rate_limits WHERE expires_at <= ?").run(now);
  const record = db.prepare(`INSERT INTO rate_limits (key, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count`).get(key, now + windowMs);
  if (record.count > max) throw new ApiError(429, "Terlalu banyak permintaan. Coba lagi nanti.");
}

export function sessionCookie(token, secure, clear = false) {
  return `kas_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 28800}${secure ? "; Secure" : ""}`;
}

export async function login(db, input) {
  const username = text(input.username, "Nama pengguna", 3, 40).toLowerCase();
  if (typeof input.password !== "string" || input.password.length > 128) throw new ApiError(422, "Kata sandi tidak valid.");
  limit(db, `login:${digest(username)}`, 10);
  limit(db, "login:global", 200);
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  // Use the same password work for unknown accounts to avoid a cheap username oracle.
  const valid = await checkPassword(input.password, user?.password_hash || `${"0".repeat(32)}:${"0".repeat(128)}`);
  if (!valid || !user) throw new ApiError(401, "Nama pengguna atau kata sandi salah.");
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(digest(token), user.id, Date.now() + 28800000);
  return token;
}
