import { canView, db, requireUser } from "../../../lib/server-data";

type FoodInput = {
  id: string;
  date: string;
  meal?: string;
  name: string;
  mode?: "total" | "per100";
  kcalPer100: number | null;
  grams: number | null;
  calories: number;
  comment?: string;
};

function food(row: Record<string, unknown>) {
  return {
    id: row.id,
    date: row.date,
    meal: row.meal,
    name: row.name,
    mode: row.mode,
    kcalPer100: row.kcal_per_100,
    grams: row.grams,
    calories: row.calories,
    comment: row.comment,
  };
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const ownerId = new URL(request.url).searchParams.get("ownerId") || user.id;
  if (!await canView(user, ownerId)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const { data, error } = await (await db())
    .from("foods")
    .select("id,date,meal,name,mode,kcal_per_100,grams,calories,comment")
    .eq("profile_id", ownerId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return Response.json({ entries: (data || []).map(food) });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as { action?: string; id?: string; entry?: FoodInput };
  const supabase = await db();
  if (body.action === "delete") {
    const { error } = await supabase.from("foods").delete().eq("id", body.id).eq("profile_id", user.id);
    if (error) throw error;
    return Response.json({ ok: true });
  }

  const e = body.entry;
  const calories = Number(e?.calories);
  const kcal = e?.kcalPer100 === null ? null : Number(e?.kcalPer100);
  const grams = e?.grams === null ? null : Number(e?.grams);
  if (!e?.id || !e?.name?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !Number.isFinite(calories) || calories <= 0) {
    return Response.json({ error: "Проверь запись" }, { status: 400 });
  }
  const { error } = await supabase.from("foods").insert({
    id: e.id,
    profile_id: user.id,
    date: e.date,
    meal: e.meal || "Другое",
    name: e.name.trim(),
    mode: e.mode || "total",
    kcal_per_100: kcal,
    grams,
    calories,
    comment: e.comment?.trim() || "",
  });
  if (error) throw error;
  return Response.json({ ok: true });
}
