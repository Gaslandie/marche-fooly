import type { CartLine } from "@/types/cart";

// Une seule propriété GA4, uniquement sur le domaine public de Marché Fooly.
const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
export const configured = /^G-[A-Z0-9]{10}$/.test(id) && process.env.VERCEL_ENV !== "preview";
const origin = "https://www.marchefooly.com";
const pages: Record<string, string> = {
  "/": "Accueil", "/boutique": "Boutique", "/categories": "Catégories",
  "/panier": "Panier", "/checkout": "Finaliser la commande",
  "/aide": "Aide", "/contact": "Contact", "/conditions": "Conditions",
};

export function publicPage(path: string) {
  if (Object.hasOwn(pages, path)) return { path, title: pages[path] };
  const item = /^\/produit\/[a-z0-9-]+~([a-f0-9]{24})$/.exec(path);
  return item ? { path: "/produit/" + item[1], title: "Fiche produit", itemId: item[1] } : null;
}

declare global {
  interface Window {
    dataLayer?: IArguments[];
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}
let loaded = false;
let activePath = "";

function tag(...args: unknown[]) {
  if (!args.length) return;
  try {
    // gtag.js attend un objet Arguments pour les commandes ajoutées à la file.
    // eslint-disable-next-line prefer-rest-params
    (window.dataLayer ??= []).push(arguments);
  } catch { /* Un bloqueur de suivi ne doit jamais interrompre une commande. */ }
}

function canSend() {
  return configured && location.origin === origin && !!activePath && location.pathname === activePath;
}

export function stopAudience(forget = false) {
  activePath = "";
  if (!configured || typeof window === "undefined" || location.origin !== origin) return;
  window[`ga-disable-${id}`] = true;
  if (forget) {
    // Seuls les cookies de mesure dédiés au site sont concernés.
    try {
      for (const name of ["mf_ga", "mf_ga_" + id.slice(2)]) {
        document.cookie = name + "=; Path=/; Max-Age=0; Secure; SameSite=Lax";
        document.cookie = name + "=; Path=/; Domain=" + location.hostname + "; Max-Age=0; Secure; SameSite=Lax";
      }
    } catch { /* Les cookies sont bloqués dans certains navigateurs. */ }
  }
}

export function visit(path: string, accepted: boolean) {
  const page = publicPage(path);
  if (!configured || location.origin !== origin || path !== location.pathname || !accepted || !page) {
    stopAudience(!accepted && loaded);
    return;
  }
  if (activePath === path) return;
  activePath = path;
  window[`ga-disable-${id}`] = false;
  // Ne transmettre ni saisie de recherche, ni paramètres, ni titre ou lien privé.
  const context = { page_location: origin + page.path, page_title: page.title, page_referrer: "" };
  if (!loaded) {
    tag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied",
      ad_personalization: "denied",
    });
    tag("js", new Date());
    tag("set", context);
    tag("config", id, {
      send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false, cookie_domain: location.hostname,
      cookie_prefix: "mf", cookie_expires: 15552000, cookie_update: false,
    });
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    try {
      document.head.appendChild(script);
      loaded = true;
    } catch { activePath = ""; return; }
  } else {
    tag("set", context);
  }
  tag("event", "page_view", context);
  if (page.itemId) tag("event", "view_item", { items: [{ item_id: page.itemId }] });
}

type Line = Pick<CartLine, "productId" | "quantity">;

export function basketEvent(event: "add_to_cart" | "view_cart" | "begin_checkout", lines: Line[], before: Line[] = []) {
  if (!canSend()) return;
  const items = lines.map(({ productId, quantity }) => ({
    item_id: productId,
    quantity: quantity - (before.find((line) => line.productId === productId)?.quantity ?? 0),
  })).filter(item => /^[a-f0-9]{24}$/.test(item.item_id) && Number.isInteger(item.quantity) && item.quantity > 0);
  if (items.length) tag("event", event, { items });
}

// Le paiement reste à effectuer. Une reprise HTTP 200 n'est pas une nouvelle commande.
export function orderPlaced(status: number) {
  if (status === 201 && canSend() && activePath === "/checkout") tag("event", "order_placed");
}
