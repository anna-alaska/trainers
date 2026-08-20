import { canView, db, requireUser } from "../../../lib/server-data";

const columns = "id,date,weight,waist,hips,chest,left_calf,right_calf,right_arm,left_arm";

type MeasurementInput = {
  id: string;
  date: string;
  weight: number;
  waist: number;
  hips: number;
  chest: number;
  leftCalf: number;
  rightCalf: number;
  rightArm: number;
  leftArm: number;
};

function measurement(row: Record<string, unknown>) {
  return {
    id: row.id,
    date: row.date,
    weight: row.weight,
    waist: row.waist,
    hips: row.hips,
    chest: row.chest,
    leftCalf: row.left_calf,
    rightCalf: row.right_calf,
    rightArm: row.right_arm,
    leftArm: row.left_arm,
  };
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const ownerId = new URL(request.url).searchParams.get("ownerId") || user.id;
  if (!await canView(user, ownerId)) return Response.json({ error: "Нет доступа" }, { status: 403 });
  const { data, error } = await (await db())
    .from("measurements")
    .select(columns)
    .eq("profile_id", ownerId)
    .order("date");
  if (error) throw error;
  return Response.json({ entries: (data || []).map(measurement) });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as { action?: string; id?: string; entry?: MeasurementInput };
  const supabase = await db();
  if (body.action === "delete") {
    const { error } = await supabase
      .from("measurements")
      .delete()
      .eq("id", body.id)
      .eq("profile_id", user.id);
    if (error) throw error;
    return Response.json({ ok: true });
  }

  const e = body.entry;
  if (!e?.id || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) {
    return Response.json({ error: "Некорректная запись" }, { status: 400 });
  }
  const values = [e.weight,e.waist,e.hips,e.chest,e.leftCalf,e.rightCalf,e.rightArm,e.leftArm].map(Number);
  if (values.some(v => !Number.isFinite(v) || v <= 0)) {
    return Response.json({ error: "Проверь значения" }, { status: 400 });
  }
  const [weight,waist,hips,chest,leftCalf,rightCalf,rightArm,leftArm] = values;
  const { error } = await supabase.from("measurements").upsert({
    id: e.id,
    profile_id: user.id,
    date: e.date,
    weight,
    waist,
    hips,
    chest,
    left_calf: leftCalf,
    right_calf: rightCalf,
    right_arm: rightArm,
    left_arm: leftArm,
    updated_at: new Date().toISOString(),
  }, { onConflict: "profile_id,date" });
  if (error) throw error;
  return Response.json({ ok: true });
}
