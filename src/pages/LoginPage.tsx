import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LockKeyhole, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { login, register } from "@/lib/auth";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname || "/";

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError("");
    const failure = mode === "login" ? await login(email, password) : await register(nombre, email, password);
    setSending(false);
    if (failure) {
      setError(failure);
      return;
    }
    navigate(from, { replace: true });
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(255,10,138,0.14),_transparent_28%),linear-gradient(180deg,_#fcfcfd,_#eef1f4)] px-4 py-10">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <img src="/logo-jd-negro.png" alt="Jesus Diaz Automotores" className="h-auto w-full max-w-[360px]" />
          <div className="space-y-4">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-slate-500">
              Jesus Diaz Automotores
            </p>
            <h1 className="max-w-3xl text-5xl font-black tracking-tight text-slate-950">
              Gestion interna modernizada para documentos, operaciones y stock.
            </h1>
            <p className="max-w-2xl text-lg text-slate-600">
              Acceso centralizado a formularios, historial de autos, recibos correlativos y herramientas operativas.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {["Panel responsive", "PDFs migrados", "Historial de autos"].map((item) => (
              <div key={item} className="rounded-2xl border border-slate-200 bg-white/80 p-5 shadow-sm">
                <p className="font-semibold text-slate-900">{item}</p>
              </div>
            ))}
          </div>
        </div>

        <Card className="border-white/60 bg-white/90 shadow-2xl shadow-slate-300/30">
          <CardContent className="space-y-6 p-8">
            <div className="space-y-2">
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-slate-400">
                Acceso
              </p>
              <h2 className="text-3xl font-bold text-slate-950">{mode === "login" ? "Iniciar sesion" : "Crear cuenta"}</h2>
              <p className="text-sm text-slate-500">
                {mode === "login"
                  ? "Ingresá con tu email y contraseña."
                  : "Después de registrarte, un administrador tiene que habilitar tu acceso."}
              </p>
            </div>

            <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
              {mode === "register" ? (
                <label className="grid gap-2 text-sm font-medium text-slate-700">
                  Nombre
                  <Input autoComplete="name" value={nombre} onChange={(event) => setNombre(event.target.value)} />
                </label>
              ) : null}
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Email
                <Input
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Contraseña
                <Input
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>

              {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

              <Button type="submit" disabled={sending} className="w-full bg-black text-white hover:bg-black/90">
                {mode === "login" ? <LockKeyhole className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}
                {mode === "login" ? (sending ? "Entrando…" : "Entrar") : sending ? "Creando cuenta…" : "Crear cuenta"}
              </Button>
            </form>

            <p className="text-center text-sm text-slate-500">
              {mode === "login" ? "¿No tenés cuenta?" : "¿Ya tenés cuenta?"}{" "}
              <button
                type="button"
                className="font-semibold text-slate-950 underline"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError("");
                }}
              >
                {mode === "login" ? "Registrate" : "Iniciá sesión"}
              </button>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
