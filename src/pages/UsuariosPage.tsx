import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useAuth, type StaffRole } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { supabase } from "@/services/supabaseClient";

type StaffRow = {
  user_id: string;
  nombre: string;
  email: string;
  rol: StaffRole;
  activo: boolean;
  created_at: string;
};

async function fetchStaff(): Promise<{ ok: boolean; rows: StaffRow[] }> {
  if (!supabase) return { ok: false, rows: [] };
  const { data, error } = await supabase
    .from("gestion_jd_staff")
    .select("user_id, nombre, email, rol, activo, created_at")
    .order("created_at", { ascending: false });
  return error ? { ok: false, rows: [] } : { ok: true, rows: (data ?? []) as StaffRow[] };
}

/** Alta y baja del personal: quien se registra queda pendiente hasta que un admin lo habilita. */
export function UsuariosPage() {
  const { session } = useAuth();
  const myId = session?.user.id ?? "";
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await fetchStaff();
    if (result.ok) setRows(result.rows);
    else setError("No se pudo cargar la lista de usuarios.");
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetchStaff().then((result) => {
      if (!active) return;
      if (result.ok) setRows(result.rows);
      else setError("No se pudo cargar la lista de usuarios.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const update = async (row: StaffRow, changes: Partial<Pick<StaffRow, "rol" | "activo">>) => {
    if (!supabase) return;
    setBusy(row.user_id);
    setError("");
    const { error: updateError } = await supabase.from("gestion_jd_staff").update(changes).eq("user_id", row.user_id);
    if (updateError) setError("No se pudo guardar el cambio.");
    await load();
    setBusy("");
  };

  const reject = async (row: StaffRow) => {
    if (!supabase || !window.confirm(`¿Rechazar a ${row.nombre || row.email}? No va a poder entrar al sistema.`)) return;
    setBusy(row.user_id);
    setError("");
    const { error: deleteError } = await supabase.from("gestion_jd_staff").delete().eq("user_id", row.user_id);
    if (deleteError) setError("No se pudo rechazar al usuario.");
    await load();
    setBusy("");
  };

  const pending = rows.filter((row) => !row.activo);
  const active = rows.filter((row) => row.activo);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión JD"
        title="Usuarios"
        description="Quien se registra queda pendiente hasta que lo habilites. Admin ve esta pantalla; vendedor no."
      />

      {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando...
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-950">Pendientes de aprobación ({pending.length})</h2>
            {pending.length === 0 ? <p className="text-sm text-slate-500">No hay registros nuevos.</p> : null}
            {pending.map((row) => (
              <UserCard key={row.user_id} row={row}>
                <Select
                  className="w-36"
                  value={row.rol}
                  disabled={busy === row.user_id}
                  onChange={(event) => void update(row, { rol: event.target.value as StaffRole })}
                >
                  <option value="vendedor">Vendedor</option>
                  <option value="admin">Admin</option>
                </Select>
                <Button
                  disabled={busy === row.user_id}
                  className="bg-black text-white hover:bg-black/90"
                  onClick={() => void update(row, { activo: true })}
                >
                  Habilitar
                </Button>
                <Button variant="outline" disabled={busy === row.user_id} onClick={() => void reject(row)}>
                  Rechazar
                </Button>
              </UserCard>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-950">Con acceso ({active.length})</h2>
            {active.map((row) => {
              const isMe = row.user_id === myId;
              return (
                <UserCard key={row.user_id} row={row} note={isMe ? "Vos" : undefined}>
                  <Select
                    className="w-36"
                    value={row.rol}
                    disabled={isMe || busy === row.user_id}
                    onChange={(event) => void update(row, { rol: event.target.value as StaffRole })}
                  >
                    <option value="vendedor">Vendedor</option>
                    <option value="admin">Admin</option>
                  </Select>
                  {isMe ? null : (
                    <Button
                      variant="outline"
                      disabled={busy === row.user_id}
                      onClick={() => void update(row, { activo: false })}
                    >
                      Quitar acceso
                    </Button>
                  )}
                </UserCard>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

function UserCard({ row, note, children }: { row: StaffRow; note?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-slate-950">
            {row.nombre || "Sin nombre"}
            {note ? <span className="ml-2 text-xs font-medium text-slate-500">({note})</span> : null}
          </p>
          <p className="truncate text-sm text-slate-500">
            {row.email} · registrado el {formatDate(row.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </CardContent>
    </Card>
  );
}
