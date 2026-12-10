import { NextRequest, NextResponse } from "next/server";
import { exportOrder } from "@/lib/sheets";
import { publicClient } from "@/lib/supabase";
import { isNotificationPreference, usesEmail, usesWhatsApp, plausibleWhatsAppNumber } from "@/lib/order-notification-preference";

type OrderItem = { title: string; author: string; isbn: string; quantity: number };
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function inputText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.trim();
}
function optionalText(value: unknown, maxLength: number): string | null {
  return value == null ? "" : inputText(value, maxLength);
}
function parseItem(value: unknown): OrderItem | null {
  if (!isRecord(value)) return null;
  const title = inputText(value.title, 300);
  const author = optionalText(value.author, 200);
  const isbn = optionalText(value.isbn, 30);
  const quantity = value.quantity;
  if (!title || author === null || isbn === null ||
      typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 30) return null;
  return { title, author, isbn, quantity };
}

export async function POST(req: NextRequest) {
  const body: unknown = await req.json().catch(() => null);
  if (!isRecord(body)) return NextResponse.json({ error: "Solicitud no válida" }, { status: 400 });

  const submittedItems = body.items;
  if (!Array.isArray(submittedItems) || submittedItems.length < 1 || submittedItems.length > 20) {
    return NextResponse.json({ error: "Añade entre 1 y 20 libros al encargo." }, { status: 400 });
  }
  const items: OrderItem[] = [];
  for (const submitted of submittedItems) {
    const item = parseItem(submitted);
    if (!item) {
      return NextResponse.json({ error: "Revisa el título, los datos y la cantidad de cada libro." }, { status: 400 });
    }
    items.push(item);
  }

  const c = isRecord(body.customer) ? body.customer : {};
  const name = inputText(c.name, 120);
  const email = optionalText(c.email, 254);
  const phone = inputText(c.phone, 30);
  const notes = optionalText(c.notes, 1000);
  if (!name || name.length < 2 || email === null ||
      (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !phone || !/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, "").length < 7 ||
      notes === null) {
    return NextResponse.json({ error: "Revisa el nombre, el teléfono y el email si lo has indicado." }, { status: 400 });
  }

  const preference = c.notificationPreference;
  if (preference !== undefined) {
    if (process.env.LER_ORDER_NOTIFICATIONS_ENABLED !== "true") {
      return NextResponse.json({ error: "Los avisos no están disponibles. Recarga la página para continuar." }, { status: 409 });
    }
    if (!isNotificationPreference(preference)) {
      return NextResponse.json({ error: "Selecciona un canal válido para los avisos." }, { status: 400 });
    }
    if (usesEmail(preference) && !email) {
      return NextResponse.json({ error: "Introduce un email para recibir los avisos." }, { status: 400 });
    }
    if (usesWhatsApp(preference) && !plausibleWhatsAppNumber(phone)) {
      return NextResponse.json({ error: "Introduce un número de WhatsApp válido, con prefijo si es internacional." }, { status: 400 });
    }
  }

  try {
    const { data: code, error } = await publicClient().rpc("place_book_order", {
      p_name: name, p_email: email || null, p_phone: phone, p_notes: notes, p_items: items,
    });
    if (error) {
      if (error.message.includes("TOO_MANY_ORDERS")) {
        return NextResponse.json({ error: "Has realizado demasiados encargos. Inténtalo más tarde." }, { status: 429 });
      }
      throw error;
    }
    let notificationPreferenceSaved = false;
    try {
      await exportOrder(String(code), {name, email, phone, notes, notificationPreference: preference}, items);
      notificationPreferenceSaved = preference !== undefined;
    } catch (e) {
      console.error("Order sheet export failed", e instanceof Error ? e.message : "Unknown error");
    }
    return NextResponse.json({ code, ...(preference !== undefined ? { notificationPreferenceSaved } : {}) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar el encargo. Inténtalo más tarde." }, { status: 500 });
  }
}
