import { NextResponse } from "next/server";
import { backendJson, readAuthToken } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.items) || body.items.length > 50) {
    return NextResponse.json({ message: "Panier invalide." }, { status: 400 });
  }
  const token = await readAuthToken();
  try {
    const result = await backendJson("/api/orders/quote", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ message: "Vérification du panier indisponible." }, { status: 503 });
  }
}
