import { db, mirrorToSheet, requireUser } from "../../../lib/server-data";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const d1 = await db();
  const outgoing = await d1.prepare("SELECT id,trainer_email AS trainerEmail,created_at AS createdAt FROM shares WHERE owner_user_id=? ORDER BY created_at DESC").bind(user.id).all();
  const incoming = user.role === "trainer" ? await d1.prepare(`SELECT s.owner_user_id AS ownerId,u.name,u.email FROM shares s JOIN users u ON u.id=s.owner_user_id WHERE s.trainer_email=? ORDER BY u.name`).bind(user.email).all() : { results: [] };
  return Response.json({ outgoing: outgoing.results, incoming: incoming.results });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as { email?: string };
  const email = body.email?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email) || email === user.email) return Response.json({ error: "Проверь email тренера" }, { status: 400 });
  const d1 = await db();
  const trainer = await d1.prepare("SELECT id,role FROM users WHERE email=?").bind(email).first<any>();
  if (trainer && trainer.role !== "trainer") return Response.json({ error: "Этот пользователь не указал роль тренера" }, { status: 409 });
  const share = { id: crypto.randomUUID(), ownerId: user.id, trainerEmail: email, trainerUserId: trainer?.id || null, createdAt: new Date().toISOString() };
  await d1.prepare("INSERT INTO shares(id,owner_user_id,trainer_email,trainer_user_id,created_at) VALUES(?,?,?,?,?) ON CONFLICT(owner_user_id,trainer_email) DO UPDATE SET trainer_user_id=excluded.trainer_user_id").bind(share.id,share.ownerId,email,share.trainerUserId,share.createdAt).run();
  await mirrorToSheet({ action: "share.save", share });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const { id } = await request.json() as { id: string };
  await (await db()).prepare("DELETE FROM shares WHERE id=? AND owner_user_id=?").bind(id,user.id).run();
  await mirrorToSheet({ action: "share.delete", id, ownerId: user.id });
  return Response.json({ ok: true });
}
