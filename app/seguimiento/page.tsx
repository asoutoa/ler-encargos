"use client";

import { useRef, useState } from "react";
import Link from "next/link";

const labels: Record<string, string> = {
  received: "Recibido",
  quoted: "Pendiente de confirmación",
  confirmed: "Confirmado",
  ordered: "Solicitado al proveedor",
  ready: "Listo para recoger",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

type TrackingResult = {
  code: string;
  status: string;
  items?: { title: string; quantity: number }[];
  quoted_total?: number | string | null;
};

const invalidInput = "Introduce un código de seguimiento de 12 caracteres y el teléfono o email del encargo.";
const serviceUnavailable = "No se pudo consultar el encargo en este momento. Inténtalo de nuevo en unos instantes.";

export default function Tracking() {
  const [code, setCode] = useState("");
  const [contact, setContact] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    setError("");
    setResult(null);

    const normalizedCode = code.trim().toUpperCase();
    const normalizedContact = contact.trim();
    if (!/^[A-F0-9]{12}$/.test(normalizedCode) || !normalizedContact || normalizedContact.length > 254) {
      setError(invalidInput);
      return;
    }

    inFlight.current = true;
    setLoading(true);
    try {
      const response = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalizedCode, email: normalizedContact }),
      });
      if (response.status === 404) {
        setError("No hemos encontrado el encargo con esos datos. Comprueba el código y el teléfono o email.");
      } else if (response.status === 400) {
        setError(invalidInput);
      } else if (!response.ok) {
        setError(serviceUnavailable);
      } else {
        setResult(await response.json());
      }
    } catch {
      setError(serviceUnavailable);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="shell">
      <Link href="/" className="brand"><img className="brand-logo" src="/ler-logo.svg" alt="Ler Librerías" />Volver a la librería</Link>
      <section className="hero">
        <span className="eyebrow">Ler Librerías · Santa Comba</span>
        <h1>Consulta tu encargo</h1>
        <p className="muted">Introduce tu código de seguimiento y el teléfono o email que utilizaste al realizar el encargo.</p>
      </section>
      <form className="card stack" onSubmit={submit} aria-busy={loading}>
        <label>Código de seguimiento
          <input required className="input" autoCapitalize="characters" autoComplete="off" spellCheck={false} value={code} disabled={loading} onChange={(e) => setCode(e.target.value)} />
        </label>
        <label>Teléfono o email
          <input required className="input" type="text" autoCapitalize="none" spellCheck={false} value={contact} disabled={loading} onChange={(e) => setContact(e.target.value)} />
        </label>
        <button className="button" disabled={loading}>{loading ? "Consultando..." : "Consultar"}</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
      {result && (
        <div className="card stack" style={{ marginTop: 24 }} aria-live="polite">
          <span className="badge">{labels[result.status] || result.status}</span>
          <h2>Encargo #{result.code}</h2>
          {result.items?.map((book, index) => <p key={index}>{book.quantity} × {book.title}</p>)}
          {result.quoted_total != null && <p>Importe confirmado: {Number(result.quoted_total).toFixed(2)} €</p>}
        </div>
      )}
    </main>
  );
}
