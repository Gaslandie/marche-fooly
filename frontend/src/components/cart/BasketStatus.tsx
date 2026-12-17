"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

export default function BasketStatus({ checkout = false }: { checkout?: boolean }) {
  const { quote, problem, reference, refresh, clearCart } = useCart();
  if (reference) return (
    <div className="alert alert-success" role="status">
      Commande déjà enregistrée.{" "}
      <Link href={"/commande/" + reference} onClick={() => clearCart()}>Voir la commande</Link>
    </div>
  );
  if (problem) return (
    <div className="alert alert-warning small" role="alert">
      {problem}{" "}
      {checkout && <Link href="/panier">Voir le panier</Link>}{" "}
      <button type="button" className="btn btn-link p-0" onClick={refresh}>Vérifier à nouveau</button>
    </div>
  );
  if (!quote) return <p role="status" className="text-secondary small">Vérification des prix et du stock…</p>;
  return null;
}
