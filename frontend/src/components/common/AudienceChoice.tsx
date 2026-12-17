"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { basketEvent, publicPage, stopAudience, visit } from "@/lib/audience";
import { siteConfig } from "@/config/site";

type Choice = "yes" | "no";
const key = "mf_audience_v1";
const duration = 180 * 24 * 60 * 60 * 1000;
let memory = "";

function preference() {
  if (location.origin !== siteConfig.url) return "off";
  let raw = memory;
  try { raw ||= localStorage.getItem(key) ?? ""; } catch { /* Stockage indisponible. */ }
  const [choice, expiration] = raw.split("|");
  return (choice === "yes" || choice === "no") && Number(expiration) > Date.now() ? choice : "ask";
}

function subscribe(refresh: () => void) {
  function sync(event: StorageEvent) {
    if (event.key === key || event.key === null) { memory = ""; refresh(); }
  }
  window.addEventListener("storage", sync);
  window.addEventListener(key, refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(key, refresh);
    window.removeEventListener("focus", refresh);
  };
}

export default function AudienceChoice() {
  const path = usePathname();
  const choice = useSyncExternalStore(subscribe, preference, () => "off");
  const [editing, setEditing] = useState(false);
  const { quote, problem, drawerOpen } = useCart();
  const seen = useRef("");
  const toggle = useRef<HTMLButtonElement>(null);
  const visible = editing || (choice === "ask" && publicPage(path) && !["/panier", "/checkout", "/conditions"].includes(path));

  useEffect(() => {
    if (choice === "off") return;
    visit(path, choice === "yes");
    if (choice === "no") stopAudience(true);
  }, [choice, path]);

  useEffect(() => {
    const screen = drawerOpen ? "drawer" : ["/panier", "/checkout"].includes(path) ? path : "";
    if (!screen || choice !== "yes") { seen.current = ""; return; }
    if (!quote || problem || seen.current === screen) return;
    seen.current = screen;
    basketEvent(screen === "/checkout" ? "begin_checkout" : "view_cart",
      quote.lines.map(({ product, quantity }) => ({ productId: product, quantity })));
  }, [choice, drawerOpen, path, quote, problem]);

  function choose(value: Choice) {
    if (value === "no") stopAudience(true);
    memory = value + "|" + (Date.now() + duration);
    try { localStorage.setItem(key, memory); memory = ""; } catch { /* Choix limité à cet onglet. */ }
    window.dispatchEvent(new Event(key));
    if (editing) toggle.current?.focus({ preventScroll: true });
    setEditing(false);
  }

  if (choice === "off") return null;
  return (
    <>
      <button type="button" ref={toggle} className="btn btn-link p-0 text-start text-reset"
        aria-expanded={!!visible} onClick={() => setEditing(!editing)}>
        Mes préférences de mesure d’audience
      </button>
      {visible && !drawerOpen && (
        <aside aria-label="Mesure d’audience" className="position-fixed bottom-0 end-0 m-2 p-3 rounded-3 border shadow bg-white text-dark text-start"
          style={{ zIndex: 1030, width: "min(25rem, calc(100vw - 1rem))", maxHeight: "70svh", overflowY: "auto" }}>
          <strong>Mesure d’audience</strong>
          <div className="small my-2 text-dark">
            Acceptez-vous les cookies de Google Analytics pour mesurer les visites, les paniers et les commandes ?
            Vous pouvez refuser et continuer vos achats. <Link className="text-dark text-decoration-underline"
              href="/conditions#mesure" onClick={() => setEditing(false)}>En savoir plus</Link>
          </div>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-outline-dark flex-fill" onClick={() => choose("no")}>Refuser</button>
            <button type="button" className="btn btn-outline-dark flex-fill" onClick={() => choose("yes")}>Accepter</button>
          </div>
        </aside>
      )}
    </>
  );
}
