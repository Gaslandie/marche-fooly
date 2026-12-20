/**
 * Lib: orderStatus (MODULE PUR — importable serveur ET client)
 *
 * Rôle du fichier :
 *   Données et logique d'AFFICHAGE des statuts de commande, sans aucune
 *   I/O :
 *     - `ORDER_STATUS_FLOW` : ordre canonique des statuts actifs.
 *     - `ORDER_STATUS_LABEL` / `ORDER_STATUS_CLASS` : libellés FR + classes
 *       Bootstrap pour les 6 statuts backend.
 *     - `orderStatusLabel()` / `orderStatusClass()` : accès avec fallback.
 *     - `buildOrderTimeline(status)` : timeline d'affichage PURE et
 *       déterministe dérivée d'un statut.
 *
 * Pourquoi un fichier séparé de `lib/orders.ts` :
 *   `lib/orders.ts` importe `lib/auth` (-> `next/headers`), il est donc
 *   SERVEUR UNIQUEMENT. Ces helpers-ci sont PURS : on les isole pour
 *   pouvoir les importer depuis des Client Components (OrderCard,
 *   OrdersHistory) SANS tirer de code serveur dans le bundle navigateur.
 *
 * Où il est utilisé :
 *   - components/orders/OrderCard.tsx, OrdersToolbar.tsx, OrdersHistory.tsx
 *   - app/commandes/page.tsx, app/commande/[reference]/page.tsx
 *   - futur espace vendeur/admin (mêmes statuts).
 *
 * Note pour GitHub Copilot :
 *   - 6 statuts backend : pending, confirmed, preparing, shipped,
 *     delivered, cancelled.
 *   - `buildOrderTimeline` : même entrée -> même sortie, aucun effet de bord.
 */

import type { TimelineStep } from "@/types/order";

/** Ordre canonique des statuts « actifs » (hors annulation). */
export const ORDER_STATUS_FLOW = [
  "pending",
  "confirmed",
  "preparing",
  "shipped",
  "delivered",
] as const;

/**
 * Transition de statut proposable à un VENDEUR depuis l'UI.
 * `intent` sert seulement à la présentation (couleur du bouton).
 */
export type SellerStatusTransition = {
  target: string;
  label: string;
  intent: "advance" | "cancel";
};

/**
 * Miroir FRONTEND de la machine d'état backend (acteur = seller).
 * Source de vérité = backend (STATUS_TRANSITIONS dans orderController).
 * Ce miroir sert UNIQUEMENT à n'afficher que les boutons autorisés ;
 * le backend revérifie et reste juge final (422 si transition interdite,
 * 403 si l'acteur n'est pas autorisé).
 */
const SELLER_TRANSITIONS: Record<string, SellerStatusTransition[]> = {
  pending: [
    { target: "confirmed", label: "Confirmer la commande", intent: "advance" },
    { target: "cancelled", label: "Annuler", intent: "cancel" },
  ],
  confirmed: [
    { target: "preparing", label: "Mettre en préparation", intent: "advance" },
    { target: "cancelled", label: "Annuler", intent: "cancel" },
  ],
  preparing: [
    { target: "shipped", label: "Marquer comme expédiée", intent: "advance" },
    { target: "cancelled", label: "Annuler", intent: "cancel" },
  ],
  shipped: [
    { target: "delivered", label: "Marquer comme livrée", intent: "advance" },
    // Le vendeur aussi peut annuler après expédition (problème de
    // logistique, intempéries… — décision cliente du 22/09/2026).
    { target: "cancelled", label: "Annuler", intent: "cancel" },
  ],
  delivered: [],
  cancelled: [],
};

/**
 * Transitions de statut autorisées à un vendeur depuis un statut donné.
 * PURE. Renvoie `[]` pour les états terminaux ou inconnus.
 */
export function getSellerStatusTransitions(
  status: string,
  pickup = false,
): SellerStatusTransition[] {
  const actions = SELLER_TRANSITIONS[status] ?? [];
  if (!pickup) return actions;
  // Les étapes enregistrées restent les mêmes pour les deux modes de réception.
  return actions.map((action) => {
    if (action.target === "shipped") return { ...action, label: "Signaler que la commande est prête" };
    if (action.target === "delivered") return { ...action, label: "Confirmer le retrait par le client" };
    return action;
  });
}

/**
 * Statuts depuis lesquels un ACHETEUR peut encore annuler sa commande.
 * Miroir de la machine d'état backend (customer -> cancelled) : décision
 * cliente du 22/09/2026, l'acheteur peut annuler tant qu'il n'a pas reçu
 * sa commande — donc tout statut avant "delivered", expédition comprise.
 * (Le vendeur a les mêmes possibilités via SELLER_TRANSITIONS : problème
 * de logistique, intempéries…) Le backend revérifie et reste juge final.
 */
const CUSTOMER_CANCELLABLE_STATUSES = new Set([
  "pending",
  "confirmed",
  "preparing",
  "shipped",
]);

/** Vrai si l'acheteur peut encore annuler une commande à ce statut. PURE. */
export function isCustomerCancellable(status: string): boolean {
  return CUSTOMER_CANCELLABLE_STATUSES.has(status);
}

/** Libellés français des 6 statuts backend. */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "En attente de confirmation",
  confirmed: "Confirmée",
  preparing: "En préparation",
  shipped: "Expédiée",
  delivered: "Livrée",
  cancelled: "Annulée",
};

/** Classes de couleur Bootstrap (`bg-<classe>`) par statut. */
export const ORDER_STATUS_CLASS: Record<string, string> = {
  pending: "warning",
  confirmed: "info",
  preparing: "info",
  shipped: "primary",
  delivered: "success",
  cancelled: "danger",
};

/** Libellé d'un statut (fallback = code brut si inconnu). */
export function orderStatusLabel(status: string, pickup = false): string {
  if (pickup && status === "shipped") return "Prête à retirer";
  if (pickup && status === "delivered") return "Retirée";
  return ORDER_STATUS_LABEL[status] ?? status;
}

/** Classe Bootstrap d'un statut (fallback neutre si inconnu). */
export function orderStatusClass(status: string): string {
  return ORDER_STATUS_CLASS[status] ?? "secondary";
}

// Métadonnées d'affichage de chaque étape du flux actif.
const FLOW_STEPS: Record<
  (typeof ORDER_STATUS_FLOW)[number],
  { icon: string; label: string; description: string }
> = {
  pending: {
    icon: "bi bi-check-circle-fill",
    label: "Commande passée",
    description: "Commande enregistrée.",
  },
  confirmed: {
    icon: "bi bi-clipboard-check",
    label: "Confirmée",
    description: "Le vendeur a accepté la commande.",
  },
  preparing: {
    icon: "bi bi-box-seam",
    label: "En préparation",
    description: "Le vendeur prépare les articles.",
  },
  shipped: {
    icon: "bi bi-truck",
    label: "Expédiée",
    description: "La commande est en route.",
  },
  delivered: {
    icon: "bi bi-house-check",
    label: "Livrée",
    description: "Le client a reçu sa commande.",
  },
};

/**
 * Construit une timeline d'affichage à partir d'un statut de commande.
 * PURE et déterministe : aucune I/O, même entrée -> même sortie.
 *
 * - Statut « actif » : les étapes avant le statut courant sont `done`,
 *   l'étape courante est `active` (ou `done` si delivered), les suivantes
 *   sont `pending`.
 * - Statut « cancelled » : timeline dédiée (passée -> annulée).
 */
const PICKUP_STEPS = {
  shipped: {
    icon: "bi bi-shop",
    label: orderStatusLabel("shipped", true),
    description: "La commande est prête chez le vendeur.",
  },
  delivered: {
    icon: "bi bi-bag-check",
    label: orderStatusLabel("delivered", true),
    description: "Le client a retiré sa commande.",
  },
};

export function buildOrderTimeline(status: string, pickup = false): TimelineStep[] {
  if (status === "cancelled") {
    return [
      {
        icon: "bi bi-check-circle-fill",
        label: "Commande passée",
        description: "Commande enregistrée.",
        state: "done",
      },
      {
        icon: "bi bi-x-circle-fill",
        label: "Annulée",
        description: "Cette commande a été annulée.",
        state: "active",
      },
    ];
  }

  const currentIndex = ORDER_STATUS_FLOW.indexOf(
    status as (typeof ORDER_STATUS_FLOW)[number],
  );
  const safeIndex = currentIndex === -1 ? 0 : currentIndex;
  const isDelivered = status === "delivered";

  return ORDER_STATUS_FLOW.map((step, index) => {
    const meta = pickup && (step === "shipped" || step === "delivered")
      ? PICKUP_STEPS[step]
      : FLOW_STEPS[step];
    let state: TimelineStep["state"];
    if (index < safeIndex) {
      state = "done";
    } else if (index === safeIndex) {
      state = isDelivered ? "done" : "active";
    } else {
      state = "pending";
    }
    return { ...meta, state, description: state === "pending" ? "Étape à venir" : meta.description };
  });
}
