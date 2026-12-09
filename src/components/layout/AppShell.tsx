import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  CarFront,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  Inbox,
  LogOut,
  Menu,
  ScanText,
  ScrollText,
  Search,
  ShieldAlert,
  StickyNote,
  Tag,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import { logout } from "@/lib/auth";
import { useInstallApp } from "@/lib/installPrompt";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { listVehiclesWithMissingSaleData } from "@/lib/saleMissingData";
import { listVehicles } from "@/services/vehiclesService";
import { supabase } from "@/services/supabaseClient";

// El asistente flotante no hace falta para pintar el menu: se descarga aparte
// y no suma peso a la carga inicial de cada pantalla.
const VehicleAssistant = lazy(() =>
  import("@/components/assistant/VehicleAssistant").then((m) => ({ default: m.VehicleAssistant })),
);

const SIDEBAR_KEY = "jd-sidebar-collapsed";

const navigation = [
  { to: "/", label: "Inicio", icon: Home },
  { to: "/autos", label: "Historial de Autos", icon: CarFront },
  { to: "/ventas", label: "Ventas", icon: FileSpreadsheet },
  { to: "/ventas/seguimientos", label: "Seguimientos", icon: ClipboardList },
  { to: "/ventas/documentos", label: "Documentos", icon: FileText },
  { to: "/boletos", label: "Cargar boletos", icon: ScanText },
  { to: "/leads", label: "Leads", icon: Inbox },
  { to: "/ventas/clientes", label: "Clientes", icon: Users },
  { to: "/mijd", label: "MI-JD", icon: Smartphone },
  { to: "/consultas", label: "Consultas", icon: Search },
  { to: "/lista-precios", label: "Lista de precios", icon: Tag },
  { to: "/infracciones", label: "Infracciones", icon: ShieldAlert },
  { to: "/pendientes", label: "Pendientes", icon: StickyNote },
];

function isPathInSection(pathname: string, paths: string[]) {
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isNavigationItemActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";

  if (to === "/ventas") {
    return isPathInSection(pathname, [
      "/ventas",
      "/ventas/seguimientos",
      "/ventas/documentos",
      "/calculadora-0km",
    ]);
  }

  return pathname === to || pathname.startsWith(`${to}/`);
}

export function AppShell() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === "1");
  const location = useLocation();
  const navigate = useNavigate();
  const [missingSales, setMissingSales] = useState(0);
  const [newRequests, setNewRequests] = useState(0);
  const installApp = useInstallApp();

  const handleInstall = async () => {
    if (installApp.needsInstructions) {
      window.alert(
        [
          "Para instalar Gestión JD en el iPhone:",
          "",
          "1. Tocá el botón Compartir de Safari (el cuadrado con la flecha).",
          "2. Elegí “Agregar a pantalla de inicio”.",
          "3. Tocá “Agregar”.",
        ].join("\n"),
      );
      return;
    }
    await installApp.install();
  };

  // Contador rojo en "Ventas": autos vendidos con datos sin cargar.
  useEffect(() => {
    let active = true;
    listVehicles()
      .then((vehicles) => {
        if (active) setMissingSales(listVehiclesWithMissingSaleData(vehicles).length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [location.pathname]);

  // Contador en "MI-JD": solicitudes nuevas de clientes desde la app.
  useEffect(() => {
    let active = true;
    // Consulta directa (y no miJdService) para no sumar ese modulo a la carga inicial.
    if (supabase) {
      void supabase
        .from("gestion_jd_client_requests")
        .select("id", { count: "exact", head: true })
        .eq("estado", "nueva")
        .then(({ count }) => active && setNewRequests(count ?? 0));
    }
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const currentLabel = useMemo(
    () => {
      const currentItem = [...navigation]
        .sort((a, b) => b.to.length - a.to.length)
        .find((item) => isNavigationItemActive(location.pathname, item.to));

      if (location.pathname === "/notas-version") return "Notas de versión";
      return currentItem?.label ?? "Gestion JD";
    },
    [location.pathname],
  );

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const sidebarWidth = collapsed ? "lg:w-[96px]" : "lg:w-[292px]";

  const navContent = (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden bg-black text-white shadow-2xl shadow-black/20 transition-all duration-300",
        collapsed ? "w-[96px]" : "w-[292px]",
      )}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-5">
        <Link
          to="/"
          className={cn("overflow-hidden transition-all", collapsed ? "w-0 opacity-0" : "w-full opacity-100")}
        >
          <img
            src="/logo-jd-negro.png"
            alt="Jesus Diaz Automotores"
            className="h-auto w-[190px] rounded-md bg-black"
          />
        </Link>

        <div className="flex items-center gap-2">
          <button
            className="rounded-xl p-2 text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
          <button
            className="hidden rounded-xl border border-white/10 bg-white/5 p-2 text-white/80 transition hover:bg-white/10 hover:text-white lg:block"
            onClick={toggleCollapsed}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              title={collapsed ? item.label : undefined}
              className={() =>
                cn(
                  "group flex items-center rounded-2xl px-3 py-3 text-sm font-medium transition",
                  collapsed ? "justify-center" : "gap-3",
                  isNavigationItemActive(location.pathname, item.to)
                    ? "bg-[#ff0a8a] text-white"
                    : "text-white/72 hover:bg-white/10 hover:text-white",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap transition-all duration-300",
                  collapsed ? "w-0 opacity-0" : "w-auto opacity-100",
                )}
              >
                {item.label}
              </span>
              {item.to === "/mijd" && newRequests > 0 ? (
                <span
                  title={`${newRequests} solicitudes nuevas`}
                  className={cn(
                    "rounded-full bg-[#ff0a8a] px-2 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/40",
                    collapsed ? "absolute ml-8 -mt-6" : "ml-auto",
                  )}
                >
                  {newRequests}
                </span>
              ) : null}
              {item.to === "/ventas" && missingSales > 0 ? (
                <span
                  title={`${missingSales} ventas con datos faltantes`}
                  className={cn(
                    "rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white",
                    collapsed ? "absolute ml-8 -mt-6" : "ml-auto",
                  )}
                >
                  {missingSales}
                </span>
              ) : null}
            </NavLink>
          );
        })}
        <NavLink
          to="/notas-version"
          onClick={() => setOpen(false)}
          title={collapsed ? "Notas de versión" : undefined}
          className={() =>
            cn(
              "mt-2 flex items-center rounded-xl px-3 py-1.5 text-xs font-medium transition",
              collapsed ? "justify-center" : "gap-2",
              location.pathname === "/notas-version" ? "bg-white/15 text-white" : "text-white/45 hover:bg-white/10 hover:text-white/80",
            )
          }
        >
          <ScrollText className="h-3.5 w-3.5 shrink-0" />
          {collapsed ? null : <span className="whitespace-nowrap">Notas de versión</span>}
        </NavLink>
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        {installApp.available ? (
          <Button
            className={cn(
              "mb-2 w-full bg-[#ff0a8a] text-white hover:bg-[#e00079]",
              collapsed ? "justify-center px-0" : "justify-start",
            )}
            onClick={() => void handleInstall()}
            title={collapsed ? "Instalar app" : undefined}
          >
            <Download className={cn("h-4 w-4 shrink-0", collapsed ? "" : "mr-2")} />
            <span className={cn("transition-all", collapsed ? "hidden" : "inline")}>Instalar app</span>
          </Button>
        ) : null}
        <Button
          variant="secondary"
          className={cn(
            "w-full bg-white/8 text-white hover:bg-white/12",
            collapsed ? "justify-center px-0" : "justify-start",
          )}
          onClick={handleLogout}
          title={collapsed ? "Cerrar sesion" : undefined}
        >
          <LogOut className={cn("h-4 w-4 shrink-0", collapsed ? "" : "mr-2")} />
          <span className={cn("transition-all", collapsed ? "hidden" : "inline")}>Cerrar sesion</span>
        </Button>
        <p
          className={cn(
            "mt-3 text-xs text-white/45 transition-all",
            collapsed ? "hidden" : "block",
          )}
        >
          Desarrollado por felipe lentini
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f7f8]">
      <div
        className={cn(
          "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block",
          sidebarWidth,
        )}
      >
        {navContent}
      </div>

      {open ? (
        <div className="fixed inset-0 z-40 bg-black/45 lg:hidden">
          <div className="h-full w-[292px]">{navContent}</div>
        </div>
      ) : null}

      <div
        className={cn(
          "min-h-screen transition-all duration-300",
          collapsed ? "lg:ml-[128px]" : "lg:ml-[324px]",
        )}
      >
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                className="rounded-xl border border-slate-300 p-2 text-slate-700 lg:hidden"
                onClick={() => setOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{currentLabel}</h2>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
      <Suspense fallback={null}>
        <VehicleAssistant />
      </Suspense>
    </div>
  );
}
