import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: "client" | "trainer";
  createdAt: string;
};

type ProfileRow = {
  id: string;
  email: string;
  name: string;
  role: "client" | "trainer";
  created_at: string;
};

let adminClient: SupabaseClient | null = null;

export async function runtimeEnv() {
  return (await import("cloudflare:workers")).env as Record<string, string | undefined>;
}

export async function db() {
  if (adminClient) return adminClient;
  const env = await runtimeEnv();
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase environment is not configured");
  adminClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return adminClient;
}

export function authEmail(request: Request) {
  return request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() || null;
}

export function authExternalId(request: Request) {
  const id = request.headers.get("oai-authenticated-user-id")?.trim();
  if (id) return `openai:${id}`;
  const email = authEmail(request);
  return email ? `email:${email}` : null;
}

function toAppUser(row: ProfileRow): AppUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at,
  };
}

export async function requireUser(request: Request): Promise<AppUser | null> {
  const externalId = authExternalId(request);
  const email = authEmail(request);
  if (!externalId || !email) return null;
  const supabase = await db();
  const { data: byExternalId, error: externalIdError } = await supabase
    .from("profiles")
    .select("id,email,name,role,created_at")
    .eq("external_user_id", externalId)
    .limit(1)
    .maybeSingle<ProfileRow>();
  if (externalIdError) throw externalIdError;
  if (byExternalId) return toAppUser(byExternalId);
  const { data: byEmail, error: emailError } = await supabase
    .from("profiles")
    .select("id,email,name,role,created_at")
    .eq("email", email)
    .limit(1)
    .maybeSingle<ProfileRow>();
  if (emailError) throw emailError;
  return byEmail ? toAppUser(byEmail) : null;
}

export async function canView(viewer: AppUser, ownerId: string) {
  if (viewer.id === ownerId) return true;
  if (viewer.role !== "trainer") return false;
  const { data, error } = await (await db())
    .from("shares")
    .select("id")
    .eq("owner_profile_id", ownerId)
    .eq("trainer_email", viewer.email)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export function profileFromRow(row: ProfileRow) {
  return toAppUser(row);
}
