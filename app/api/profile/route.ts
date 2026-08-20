import { authEmail, authExternalId, db, profileFromRow, requireUser } from "../../../lib/server-data";

export async function GET(request: Request) {
  const email = authEmail(request);
  if (!email) return Response.json({ error: "Нужен вход" }, { status: 401 });
  const user = await requireUser(request);
  return user ? Response.json({ user }) : Response.json({ email }, { status: 404 });
}

export async function POST(request: Request) {
  const email = authEmail(request);
  const externalId = authExternalId(request);
  if (!email || !externalId) return Response.json({ error: "Нужен вход" }, { status: 401 });
  const body = await request.json() as { name?: string; role?: string };
  const name = body.name?.trim();
  const role = body.role === "trainer" ? "trainer" : "client";
  if (!name || name.length > 80) return Response.json({ error: "Укажи имя" }, { status: 400 });

  const supabase = await db();
  const { data: byExternalId, error: externalIdError } = await supabase
    .from("profiles")
    .select("id,created_at")
    .eq("external_user_id", externalId)
    .limit(1)
    .maybeSingle<{ id: string; created_at: string }>();
  if (externalIdError) throw externalIdError;
  const { data: byEmail, error: emailError } = byExternalId ? { data: null, error: null } : await supabase
    .from("profiles")
    .select("id,created_at")
    .eq("email", email)
    .limit(1)
    .maybeSingle<{ id: string; created_at: string }>();
  if (emailError) throw emailError;
  const existing = byExternalId || byEmail;

  const values = {
    ...(existing?.id ? { id: existing.id } : {}),
    external_user_id: externalId,
    email,
    name,
    role,
    updated_at: new Date().toISOString(),
  };
  const query = existing?.id
    ? supabase.from("profiles").update(values).eq("id", existing.id)
    : supabase.from("profiles").insert(values);
  const { data: row, error } = await query.select("id,email,name,role,created_at").single();
  if (error) throw error;

  const { error: shareError } = await supabase
    .from("shares")
    .update({ trainer_profile_id: row.id })
    .eq("trainer_email", email);
  if (shareError) throw shareError;
  return Response.json({ user: profileFromRow(row) });
}
