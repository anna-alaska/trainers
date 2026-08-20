import { canView, db, mirrorToSheet, requireUser } from "../../../lib/server-data";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const ownerId = new URL(request.url).searchParams.get("ownerId") || user.id;
  if (!await canView(user, ownerId)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const result = await (await db()).prepare(`SELECT id,date,meal,name,mode,kcal_per_100 AS kcalPer100,grams,calories,comment FROM foods WHERE user_id=? ORDER BY date DESC,created_at DESC`).bind(ownerId).all();
  return Response.json({ entries: result.results });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as any;
  if (body.action === "delete") {
    await (await db()).prepare("DELETE FROM foods WHERE id=? AND user_id=?").bind(body.id,user.id).run();
    await mirrorToSheet({ action: "food.delete", id: body.id, userId: user.id });
    return Response.json({ ok: true });
  }
  const e = body.entry;
  const calories = Number(e?.calories), kcal = e?.kcalPer100 === null ? null : Number(e?.kcalPer100), grams = e?.grams === null ? null : Number(e?.grams);
  if (!e?.name?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !Number.isFinite(calories) || calories <= 0) return Response.json({ error: "Проверь запись" }, { status: 400 });
  await (await db()).prepare(`INSERT INTO foods(id,user_id,date,meal,name,mode,kcal_per_100,grams,calories,comment,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(e.id,user.id,e.date,e.meal || "Другое",e.name.trim(),e.mode || "total",kcal,grams,calories,e.comment?.trim() || "",new Date().toISOString()).run();
  await mirrorToSheet({ action: "food.save", userId: user.id, entry: e });
  return Response.json({ ok: true });
}
