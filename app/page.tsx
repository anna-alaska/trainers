import { getChatGPTUser, chatGPTSignInPath } from "./chatgpt-auth";
import Dashboard from "./Dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const auth = await getChatGPTUser();
  if (!auth) return <main className="welcome"><div className="welcome-card"><p className="eyebrow">Личный дневник здоровья</p><h1>Мои замеры</h1><p>Замеры, питание и наглядная динамика — в одном спокойном пространстве.</p><a className="primary link-button" href={chatGPTSignInPath("/")}>Войти или зарегистрироваться</a><small>Вход защищён ChatGPT. Отдельный пароль приложению не передаётся.</small></div></main>;
  return <Dashboard authEmail={auth.email} authName={auth.fullName || ""} />;
}
