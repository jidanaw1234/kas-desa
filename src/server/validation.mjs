export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function text(value, label, min = 1, max = 100) {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    throw new ApiError(422, `${label} harus berisi ${min}–${max} karakter.`);
  }
  return value.trim();
}

export function integer(value, label, max = 100000000000) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new ApiError(422, `${label} tidak valid.`);
  return value;
}

export function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "2000-01-01" || value > "2100-12-31" ||
    !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ApiError(422, "Tanggal tidak valid.");
  }
  return value;
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export async function readBody(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415, "Gunakan JSON.");
  if (!request.body) throw new ApiError(422, "Isi permintaan tidak valid.");
  const reader = request.body.getReader();
  let length = 0;
  const chunks = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 16384) { await reader.cancel(); throw new ApiError(413, "Permintaan terlalu besar."); }
    chunks.push(value);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw new ApiError(422, "JSON tidak valid."); }
}
