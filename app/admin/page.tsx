"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";

const labels = {
  received: "Recibido",
  quoted: "Pendiente de confirmación",
  confirmed: "Confirmado",
  ordered: "Pedido al proveedor",
  ready: "Listo para recoger",
  delivered: "Entregado",
  cancelled: "Cancelado",
} as const;
type Status = keyof typeof labels;
const statuses = Object.keys(labels) as Status[];
type Order = {
  id: string;
  tracking_code: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  notes: string | null;
  status: Status;
  order_items: { title: string; quantity: number }[] | null;
};
type Feedback = { kind: "success" | "error"; text: string };

function CopyStatus({ status, code, disabled }: { status: Status; code: string; disabled: boolean }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const isCopying = useRef(false);
  const text = `Ler Librerías · Encargo ${code}: ${labels[status]}.
Consulta el estado en https://ler-encargos.vercel.app/seguimiento`;
  const unavailable = disabled || !labels[status] || !/^[A-F0-9]{12}$/i.test(code);

  async function copy() {
    if (unavailable || isCopying.current) return;
    isCopying.current = true;
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    } finally {
      isCopying.current = false;
    }
  }

  return (
    <div className="stack">
      <button className="button ghost" type="button" disabled={unavailable} onClick={() => void copy()}>Copiar aviso de estado</button>
      {!unavailable && copyState === "copied" && <p className="muted" role="status">Aviso copiado. No se ha enviado.</p>}
      {!unavailable && copyState === "manual" && (
        <label>Copia el aviso manualmente
          <textarea className="input" rows={3} readOnly value={text} onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
    </div>
  );
}

export default function Admin() {
  const [sb] = useState(() => createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  ));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const [pending, setPending] = useState<Record<string, Status>>({});
  const [unconfirmed, setUnconfirmed] = useState<Record<string, boolean>>({});
  const saving = useRef(new Set<string>());

  async function refresh() {
    const { data, error } = await sb.from("orders")
      .select("id,tracking_code,customer_name,customer_email,customer_phone,notes,status,order_items(title,quantity)")
      .order("created_at", { ascending: false });
    if (error) setMessage("No se pudieron cargar los pedidos. Comprueba tu conexión o tus permisos.");
    else {
      setOrders(data || []);
      setUnconfirmed({});
      setMessage("");
    }
  }

  useEffect(() => {
    sb.auth.getUser().then(({ data }) => {
      if (data.user) {
        setSession(true);
        void refresh();
      }
    });
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setMessage("No se pudo iniciar sesión.");
      else {
        setSession(true);
        setPassword("");
        await refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  function showFeedback(id: string, value: Feedback) {
    setFeedback((previous) => ({ ...previous, [id]: value }));
  }

  function applyStatus(id: string, status: Status) {
    setOrders((previous) => previous.map((order) => order.id === id ? { ...order, status } : order));
    setUnconfirmed((previous) => {
      const rest = { ...previous };
      delete rest[id];
      return rest;
    });
  }

  async function change(order: Order, nextStatus: Status) {
    const { id, status: previousStatus } = order;
    if (saving.current.has(id) || previousStatus === nextStatus) return;
    saving.current.add(id);
    setUnconfirmed((previous) => ({ ...previous, [id]: true }));
    setPending((previous) => ({ ...previous, [id]: nextStatus }));
    setFeedback((previous) => {
      const rest = { ...previous };
      delete rest[id];
      return rest;
    });

    try {
      // Only save if the displayed state is still current, and require a returned row.
      const { data, error } = await sb.from("orders")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", id).eq("status", previousStatus)
        .select("id,status").maybeSingle();
      if (error) throw error;
      if (data) {
        applyStatus(id, data.status);
        showFeedback(id, { kind: "success", text: "Estado guardado." });
        return;
      }

      const { data: current, error: readError } = await sb.from("orders")
        .select("status").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (current && current.status !== previousStatus) {
        applyStatus(id, current.status);
        showFeedback(id, {
          kind: "error",
          text: "El estado cambió antes de guardar. Se ha cargado el estado actual. Revísalo antes de cambiarlo de nuevo.",
        });
      } else {
        showFeedback(id, { kind: "error", text: "No se pudo guardar este estado. Revisa tus permisos o recarga los encargos." });
      }
    } catch {
      showFeedback(id, { kind: "error", text: "No se pudo confirmar el cambio. Recarga los encargos antes de intentarlo de nuevo." });
    } finally {
      saving.current.delete(id);
      setPending((previous) => {
        const rest = { ...previous };
        delete rest[id];
        return rest;
      });
    }
  }

  async function logout() {
    const { error } = await sb.auth.signOut();
    if (error) {
      setMessage("No se pudo cerrar sesión.");
      return;
    }
    setSession(false);
    setOrders([]);
    setUnconfirmed({});
    setFeedback({});
    setMessage("");
  }

  return (
    <main className="shell">
      <header className="top">
        <Link href="/" className="brand"><img className="brand-logo" src="/ler-logo.svg" alt="Ler Librerías" />Encargos</Link>
        <strong>Panel de administración</strong>
      </header>
      <section className="hero"><h1>Gestión de encargos</h1><p className="muted">Ler Librerías · Santa Comba</p></section>
      {message && <p className="alert" role="alert">{message}</p>}
      {!session ? (
        <form className="card stack" onSubmit={login}>
          <h2>Acceso empleados</h2>
          <input className="input" required type="email" placeholder="Correo" aria-label="Correo" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" required type="password" placeholder="Contraseña" aria-label="Contraseña" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="button" disabled={loading}>{loading ? "Entrando..." : "Iniciar sesión"}</button>
        </form>
      ) : (
        <div className="stack">
          <div className="row between">
            <span className="badge">{orders.length} encargos</span>
            <div className="row">
              <button className="button ghost" type="button" disabled={loading || Object.keys(pending).length > 0} onClick={async () => {
                setLoading(true);
                setFeedback({});
                try { await refresh(); } finally { setLoading(false); }
              }}>Recargar encargos</button>
              <button className="button ghost" type="button" disabled={loading || Object.keys(pending).length > 0} onClick={logout}>Cerrar sesión</button>
            </div>
          </div>
          {orders.map((order) => {
            const id = order.id;
            const notice = feedback[id];
            return (
              <div className="card stack" key={id}>
                <div className="row between"><strong>#{order.tracking_code} · {order.customer_name}</strong><span className="badge">{labels[order.status] || order.status}</span></div>
                <p className="muted">{order.customer_phone}{order.customer_email ? " · " + order.customer_email : ""}</p>
                <p>{order.order_items?.map((book) => book.quantity + " × " + book.title).join(", ")}</p>
                {order.notes && <p className="muted">{order.notes}</p>}
                <label>Estado<select value={pending[id] ?? order.status} disabled={loading || !!pending[id]} onChange={(e) => void change(order, e.target.value as Status)}>
                  {statuses.map((status) => <option key={status} value={status}>{labels[status]}</option>)}
                </select></label>
                <CopyStatus key={order.status + ":" + String(Boolean(pending[id])) + ":" + loading} status={order.status} code={order.tracking_code}
                  disabled={loading || Boolean(unconfirmed[id]) || Boolean(pending[id])} />
                {pending[id] && <p className="muted" role="status">Guardando…</p>}
                {notice && <p className={notice.kind === "error" ? "alert" : "muted"} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
              </div>
            );
          })}
          {orders.length === 0 && !message && <div className="card">{loading ? "Cargando encargos…" : "Todavía no hay encargos visibles."}</div>}
        </div>
      )}
    </main>
  );
}
