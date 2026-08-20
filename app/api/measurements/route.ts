import { canView, db, mirrorToSheet, requireUser } from "../../../lib/server-data";

const select = `SELECT id,date,weight,waist,hips,chest,left_calf AS leftCalf,right_calf AS rightCalf,right_arm AS rightArm,left_arm AS leftArm FROM measurements WHERE user_id=? ORDER BY date`;
const LEGACY_OWNER = "anna.alaska666@gmail.com";
const LEGACY_URL = "https://script.google.com/macros/s/AKfycbxd4a6IyjPuKn0sFyCzg6FouAS1x81ybKz6fq2yopJs5a6U6NaNv6Hu22EDjJCRGU2X1w/exec";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const ownerId = new URL(request.url).searchParams.get("ownerId") || user.id;
  if (!await canView(user, ownerId)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const d1 = await db();
  let result = await d1.prepare(select).bind(ownerId).all();
  if (ownerId === user.id && user.email === LEGACY_OWNER && result.results.length === 0) {
    try {
      const legacy = await fetch(LEGACY_URL, { cache: "no-store", redirect: "follow" }).then(r => r.json()) as { entries?: any[] };
      for (const e of legacy.entries || []) {
        const values = [e.weight,e.waist,e.hips,e.chest,e.leftCalf,e.rightCalf,e.rightArm,e.leftArm].map(Number);
        if (e.id && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && values.every(v => Number.isFinite(v) && v > 0)) await d1.prepare(`INSERT OR IGNORE INTO measurements(id,user_id,date,weight,waist,hips,chest,left_calf,right_calf,right_arm,left_arm,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind(e.id,user.id,e.date,...values,new Date().toISOString()).run();
      }
      result = await d1.prepare(select).bind(ownerId).all();
    } catch {}
  }
  return Response.json({ entries: result.results });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as any;
  if (body.action === "delete") {
    await (await db()).prepare("DELETE FROM measurements WHERE id=? AND user_id=?").bind(body.id,user.id).run();
    await mirrorToSheet({ action: "measurement.delete", id: body.id, userId: user.id });
    return Response.json({ ok: true });
  }
  const e = body.entry;
  if (!e?.id || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return Response.json({ error: "Некорректная запись" }, { status: 400 });
  const values = [e.weight,e.waist,e.hips,e.chest,e.leftCalf,e.rightCalf,e.rightArm,e.leftArm].map(Number);
  if (values.some(v => !Number.isFinite(v) || v <= 0)) return Response.json({ error: "Проверь значения" }, { status: 400 });
  await (await db()).prepare(`INSERT INTO measurements(id,user_id,date,weight,waist,hips,chest,left_calf,right_calf,right_arm,left_arm,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,date) DO UPDATE SET id=excluded.id,weight=excluded.weight,waist=excluded.waist,hips=excluded.hips,chest=excluded.chest,left_calf=excluded.left_calf,right_calf=excluded.right_calf,right_arm=excluded.right_arm,left_arm=excluded.left_arm`).bind(e.id,user.id,e.date,...values,new Date().toISOString()).run();
  await mirrorToSheet({ action: "measurement.save", userId: user.id, entry: e });
  return Response.json({ ok: true });
}
