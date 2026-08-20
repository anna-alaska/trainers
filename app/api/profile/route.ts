import { authEmail, db, ensureSchema, mirrorToSheet, requireUser } from "../../../lib/server-data";

export async function GET(request: Request) {
  const email = authEmail(request);
  if (!email) return Response.json({ error: "Нужен вход" }, { status: 401 });
  const user = await requireUser(request);
  return user ? Response.json({ user }) : Response.json({ email }, { status: 404 });
}

export async function POST(request: Request) {
  const email = authEmail(request);
  if (!email) return Response.json({ error: "Нужен вход" }, { status: 401 });
  await ensureSchema();
  const body = await request.json() as { name?: string; role?: string };
  const name = body.name?.trim();
  const role = body.role === "trainer" ? "trainer" : "client";
  if (!name || name.length > 80) return Response.json({ error: "Укажи имя" }, { status: 400 });
  const d1 = await db();
  const existing = await d1.prepare("SELECT id,created_at FROM users WHERE email=?").bind(email).first<any>();
  const user = { id: existing?.id || crypto.randomUUID(), email, name, role, createdAt: existing?.created_at || new Date().toISOString() };
  await d1.prepare("INSERT INTO users(id,email,name,role,created_at) VALUES(?,?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role").bind(user.id,email,name,role,user.createdAt).run();
  await d1.prepare("UPDATE shares SET trainer_user_id=? WHERE trainer_email=?").bind(user.id,email).run();
  await mirrorToSheet({ action: "profile.save", user });
  return Response.json({ user });
}
