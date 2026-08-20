const SHEET_URL = "https://script.google.com/macros/s/AKfycbxd4a6IyjPuKn0sFyCzg6FouAS1x81ybKz6fq2yopJs5a6U6NaNv6Hu22EDjJCRGU2X1w/exec";

export type AppUser = { id: string; email: string; name: string; role: "client" | "trainer"; createdAt: string };

export async function runtimeEnv() {
  return (await import("cloudflare:workers")).env as any;
}

export async function db() {
  const env = await runtimeEnv();
  if (!env.DB) throw new Error("D1 binding DB is unavailable");
  return env.DB;
}

export async function ensureSchema() {
  const d1 = await db();
  await d1.batch([
    d1.prepare(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('client','trainer')), created_at TEXT NOT NULL)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS measurements (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, date TEXT NOT NULL, weight REAL NOT NULL, waist REAL NOT NULL, hips REAL NOT NULL, chest REAL NOT NULL, left_calf REAL NOT NULL, right_calf REAL NOT NULL, right_arm REAL NOT NULL, left_arm REAL NOT NULL, created_at TEXT NOT NULL, UNIQUE(user_id,date))`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS foods (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, date TEXT NOT NULL, meal TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL, kcal_per_100 REAL, grams REAL, calories REAL NOT NULL, comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
    d1.prepare(`CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, trainer_email TEXT NOT NULL, trainer_user_id TEXT, created_at TEXT NOT NULL, UNIQUE(owner_user_id,trainer_email))`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS measurements_user_date_idx ON measurements(user_id,date)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS foods_user_date_idx ON foods(user_id,date)`),
    d1.prepare(`CREATE INDEX IF NOT EXISTS shares_trainer_idx ON shares(trainer_email)`),
  ]);
}

export function authEmail(request: Request) {
  return request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() || null;
}

export async function requireUser(request: Request): Promise<AppUser | null> {
  const email = authEmail(request);
  if (!email) return null;
  await ensureSchema();
  const row = await (await db()).prepare("SELECT id,email,name,role,created_at FROM users WHERE email=?").bind(email).first<any>();
  return row ? { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at } : null;
}

export async function canView(viewer: AppUser, ownerId: string) {
  if (viewer.id === ownerId) return true;
  if (viewer.role !== "trainer") return false;
  const share = await (await db()).prepare("SELECT id FROM shares WHERE owner_user_id=? AND trainer_email=?").bind(ownerId, viewer.email).first();
  return Boolean(share);
}

export async function mirrorToSheet(payload: unknown) {
  const token = (await runtimeEnv()).GOOGLE_SHEETS_TOKEN as string | undefined;
  if (!token) return false;
  try {
    const response = await fetch(SHEET_URL, { method: "POST", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...payload as object, token }), redirect: "follow" });
    return response.ok;
  } catch { return false; }
}
