import { db, requireUser } from "../../../lib/server-data";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const supabase = await db();
  const { data: outgoing, error: outgoingError } = await supabase
    .from("shares")
    .select("id,trainer_email,created_at")
    .eq("owner_profile_id", user.id)
    .order("created_at", { ascending: false });
  if (outgoingError) throw outgoingError;

  let incoming: Array<{ ownerId: string; name: string; email: string }> = [];
  if (user.role === "trainer") {
    const { data: grants, error: grantsError } = await supabase
      .from("shares")
      .select("owner_profile_id")
      .eq("trainer_email", user.email);
    if (grantsError) throw grantsError;
    const ownerIds = [...new Set((grants || []).map(x => x.owner_profile_id as string))];
    if (ownerIds.length) {
      const { data: owners, error: ownersError } = await supabase
        .from("profiles")
        .select("id,name,email")
        .in("id", ownerIds)
        .order("name");
      if (ownersError) throw ownersError;
      incoming = (owners || []).map(x => ({ ownerId: x.id, name: x.name, email: x.email }));
    }
  }
  return Response.json({
    outgoing: (outgoing || []).map(x => ({ id: x.id, trainerEmail: x.trainer_email, createdAt: x.created_at })),
    incoming,
  });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const body = await request.json() as { email?: string };
  const email = body.email?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email) || email === user.email) {
    return Response.json({ error: "Проверь email тренера" }, { status: 400 });
  }
  const supabase = await db();
  const { data: trainer, error: trainerError } = await supabase
    .from("profiles")
    .select("id,role")
    .eq("email", email)
    .limit(1)
    .maybeSingle<{ id: string; role: string }>();
  if (trainerError) throw trainerError;
  if (trainer && trainer.role !== "trainer") {
    return Response.json({ error: "Этот пользователь не указал роль тренера" }, { status: 409 });
  }
  const { error } = await supabase.from("shares").upsert({
    id: crypto.randomUUID(),
    owner_profile_id: user.id,
    trainer_email: email,
    trainer_profile_id: trainer?.id || null,
  }, { onConflict: "owner_profile_id,trainer_email" });
  if (error) throw error;
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if (!user) return Response.json({ error: "Нужна регистрация" }, { status: 401 });
  const { id } = await request.json() as { id: string };
  const { error } = await (await db()).from("shares").delete().eq("id", id).eq("owner_profile_id", user.id);
  if (error) throw error;
  return Response.json({ ok: true });
}
