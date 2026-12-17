"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useBasketQuote } from "./useBasketQuote";
import { basketEvent } from "@/lib/audience";
import type { AddCartInput, AddResult, CartLine, CartState } from "@/types/cart";
import {
  CART_MAX_LINES,
  CART_STORAGE_KEY,
  EMPTY_CART,
  clampQuantity,
  getCurrentSellerSlug,
  safeParseStored,
} from "@/lib/cart";

// Télécharger le panneau et son sélecteur seulement à la première ouverture.
const CartDrawer = dynamic(() => import("@/components/cart/CartDrawer"), {
  ssr: false,
});

// Un magasin par compte et par montage. Les paniers anonymes restent
// dans l'onglet et ne circulent jamais entre deux comptes connectés.
function createCartStore(accountId: string | null) {
  const key = accountId ? CART_STORAGE_KEY + ":" + accountId : CART_STORAGE_KEY;
  const storage = () => accountId ? window.localStorage : window.sessionStorage;
  let cartState = EMPTY_CART;
  let hydrated = false;
  const listeners = new Set<() => void>();

  function persist() {
    try { storage().setItem(key, JSON.stringify(cartState)); } catch { /* Mode privé, mémoire de cet onglet. */ }
  }

  function getSnapshot(): CartState {
    if (!hydrated && typeof window !== "undefined") {
      hydrated = true;
      try {
        cartState = safeParseStored(storage().getItem(key));
      } catch { cartState = EMPTY_CART; }
    }
    return cartState;
  }

  function subscribe(callback: () => void) {
    listeners.add(callback);
    const reload = (event: StorageEvent) => {
      if (event.key !== key || !accountId) return;
      cartState = safeParseStored(event.newValue);
      callback();
    };
    window.addEventListener("storage", reload);
    // Transfert unique du panier invité de cet onglet après identification.
    // Un panier déjà enregistré dans le compte n'est jamais écrasé.
    if (accountId) {
      try {
        const guestKey = CART_STORAGE_KEY + ":pending:" + accountId;
        const guest = safeParseStored(sessionStorage.getItem(guestKey));
        if (guest.lines.length && !getSnapshot().lines.length) {
          cartState = guest;
          localStorage.setItem(key, JSON.stringify(guest));
          sessionStorage.removeItem(guestKey);
          callback();
        }
      } catch { /* Le panier courant reste disponible. */ }
    }
    return () => {
      listeners.delete(callback);
      window.removeEventListener("storage", reload);
    };
  }

  function commit(next: CartState) {
    if (next === cartState) return;
    const previous = cartState.lines;
    const same = next.lines.length === cartState.lines.length && next.lines.every((line, i) =>
      line.productId === cartState.lines[i].productId && line.quantity === cartState.lines[i].quantity);
    cartState = next.lines.length ? {
      ...next, attemptId: same && cartState.attemptId ? cartState.attemptId : crypto.randomUUID(),
    } : EMPTY_CART;
    persist();
    for (const listener of listeners) listener();
    if (!same) basketEvent("add_to_cart", next.lines, previous);
  }

  function buildLine(input: AddCartInput, quantity: number): CartLine {
    return {
      productId: input.productId,
      productSlug: input.productSlug,
      sellerSlug: input.sellerSlug,
      name: input.name,
      vendor: input.vendor,
      icon: input.icon,
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      stock: input.stock,
      price: input.price,
      currency: input.currency,
      quantity,
    };
  }

  /* ──────────────────────────────────────────────────────────────────
   * Mutations (synchrones, sans setState React)
   * ──────────────────────────────────────────────────────────────── */

  function addItemStore(input: AddCartInput): AddResult {
    // S'assurer que l'hydratation a eu lieu avant toute lecture.
    getSnapshot();
    const qty = clampQuantity(input.quantity ?? 1);
    const current = getCurrentSellerSlug(cartState);

    if (current && current !== input.sellerSlug) {
      return {
        ok: false,
        reason: "seller-conflict",
        currentSeller: current,
        newSeller: input.sellerSlug,
      };
    }

    const existingIndex = cartState.lines.findIndex(
      (l) => l.productId === input.productId,
    );

    if (existingIndex !== -1) {
      const existing = cartState.lines[existingIndex];
      const nextLines = [...cartState.lines];
      nextLines[existingIndex] = {
        ...existing,
        ...input,
        quantity: clampQuantity(existing.quantity + qty),
      };
      commit({ lines: nextLines });
      return { ok: true };
    }

    if (cartState.lines.length >= CART_MAX_LINES) {
      return { ok: false, reason: "max-lines" };
    }

    commit({ lines: [...cartState.lines, buildLine(input, qty)] });
    return { ok: true };
  }

  /**
   * Fixe la quantité TOTALE d'une ligne (au lieu de l'ajouter).
   * Utilisé par la fiche produit : le sélecteur y affiche la quantité déjà
   * au panier, donc valider « 4 » doit laisser 4 au panier.
   * Crée la ligne si le produit n'y est pas encore.
   */
  function setItemQuantityStore(
    input: AddCartInput,
    quantity: number,
  ): AddResult {
    getSnapshot();
    const qty = clampQuantity(quantity);
    const current = getCurrentSellerSlug(cartState);

    if (current && current !== input.sellerSlug) {
      return {
        ok: false,
        reason: "seller-conflict",
        currentSeller: current,
        newSeller: input.sellerSlug,
      };
    }

    const existingIndex = cartState.lines.findIndex(
      (l) => l.productId === input.productId,
    );

    if (existingIndex !== -1) {
      const nextLines = [...cartState.lines];
      nextLines[existingIndex] = { ...nextLines[existingIndex], ...input, quantity: qty };
      commit({ lines: nextLines });
      return { ok: true };
    }

    if (cartState.lines.length >= CART_MAX_LINES) {
      return { ok: false, reason: "max-lines" };
    }

    commit({ lines: [...cartState.lines, buildLine(input, qty)] });
    return { ok: true };
  }

  function replaceCartWithStore(input: AddCartInput): void {
    getSnapshot();
    const qty = clampQuantity(input.quantity ?? 1);
    commit({ lines: [buildLine(input, qty)] });
  }

  function removeItemStore(productId: string): void {
    getSnapshot();
    commit({ lines: cartState.lines.filter((l) => l.productId !== productId) });
  }

  function updateQuantityStore(productId: string, quantity: number): void {
    getSnapshot();
    if (quantity < 1) {
      commit({ lines: cartState.lines.filter((l) => l.productId !== productId) });
      return;
    }
    const q = clampQuantity(quantity);
    commit({
      lines: cartState.lines.map((l) =>
        l.productId === productId ? { ...l, quantity: q } : l,
      ),
    });
  }

  function clearCartStore(completed?: string): void {
    // Un retour d'achat tardif ne doit pas effacer un panier modifié entre-temps.
    if (completed && completed !== cartState.attemptId) return;
    commit(EMPTY_CART);
  }

  return {
    getSnapshot, subscribe, addItem: addItemStore, setItemQuantity: setItemQuantityStore,
    replaceCartWith: replaceCartWithStore, removeItem: removeItemStore, updateQuantity: updateQuantityStore,
    clearCart: clearCartStore,
  };
}

const getServerSnapshot = () => EMPTY_CART;

/* ──────────────────────────────────────────────────────────────────
 * Context React + hook public
 * ──────────────────────────────────────────────────────────────── */

type CartContextValue = ReturnType<typeof useBasketQuote> & {
  attemptId?: string;
  lines: CartLine[];
  /** Vendeur courant (null si panier vide). */
  sellerSlug: string | null;
  /** Somme des quantités. */
  totalQuantity: number;
  /** Sous-total d'AFFICHAGE (NE PAS envoyer au backend — recalcul serveur). */
  subtotalDisplay: number;
  addItem(input: AddCartInput): AddResult;
  setItemQuantity(input: AddCartInput, quantity: number): AddResult;
  replaceCartWith(input: AddCartInput): void;
  removeItem(productId: string): void;
  updateQuantity(productId: string, quantity: number): void;
  clearCart(completed?: string): void;
  /** Panneau panier latéral (état d'interface, non persisté). */
  drawerOpen: boolean;
  openDrawer(): void;
  closeDrawer(): void;
};

const CartContext = createContext<CartContextValue | null>(null);

/** Hook public — lance une erreur si utilisé hors du Provider. */
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart doit être utilisé à l'intérieur de <CartProvider/>");
  }
  return ctx;
}

export default function CartProvider({ children, accountId }: { children: ReactNode; accountId: string | null }) {
  const store = useMemo(() => createCartStore(accountId), [accountId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const screen = drawerOpen ? "drawer" : ["/checkout", "/panier"].includes(pathname) ? pathname : "";
  const verification = useBasketQuote(state, accountId, screen);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const lines = state.lines.map((line, i) => {
    const current = verification.quote?.lines[i];
    if (!current || current.product !== line.productId) return line;
    return { ...line, price: current.price, stock: current.stock, name: current.name };
  });

  const value: CartContextValue = {
    ...store, ...verification, lines, attemptId: state.attemptId,
    sellerSlug: getCurrentSellerSlug(state),
    totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalDisplay: lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
    drawerOpen, openDrawer, closeDrawer,
  };
  return (
    <CartContext.Provider value={value}>
      {children}
      {drawerOpen && <CartDrawer />}
    </CartContext.Provider>
  );
}
