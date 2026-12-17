import { useCallback, useEffect, useState } from "react";
import type { CartState } from "@/types/cart";

type Quote = {
  lines: { product: string; quantity: number; price: number; name: string; stock: number }[];
  subtotal: number;
  deliveryFee: number;
  seller_pickup: string;
  home_delivery: string;
};

type Check = { key: string; quote?: Quote; reference?: string; message?: string };

export function useBasketQuote(cart: CartState, accountId: string | null, screen: string) {
  const [check, setCheck] = useState<Check>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const body = JSON.stringify({
    items: cart.lines.map((line) => ({ product: line.productId, quantity: line.quantity })),
    ...(accountId ? { attemptId: cart.attemptId, accountId } : {}),
  });
  const key = screen && cart.lines.length ? JSON.stringify([body, screen, revision]) : "";

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/orders/quote", {
          method: "POST", signal, headers: { "Content-Type": "application/json" }, body,
        });
        const result = await response.json();
        if (signal.aborted) return;
        if (!response.ok || !result?.data) throw new Error(result?.message || "Panier à vérifier.");
        setCheck({ key, quote: result.data.quote, reference: result.data.reference });
      } catch (error) {
        if (!signal.aborted) setCheck({ key, message: error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError)
          ? error.message : "Vérification impossible. Vérifiez votre connexion." });
      }
    }, 120);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [body, key, refresh]);

  const current = check?.key === key ? check : undefined;
  const quote = current?.quote;
  const unavailable = quote?.lines.find((line) => line.quantity > line.stock);
  const problem = current?.message || (unavailable
    ? `${unavailable.name} · ${unavailable.stock ? "Stock disponible : " + unavailable.stock : "Rupture de stock"}. Modifiez le panier.`
    : undefined);
  return { quote, problem, reference: current?.reference, refresh };
}
