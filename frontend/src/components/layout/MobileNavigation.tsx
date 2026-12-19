"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import CartIcon from "@/components/cart/CartIcon";
import type { SellerCta } from "@/lib/sellerCta";
import type { CategoryItem } from "@/types/catalog";
import styles from "@/styles/mobileNavigation.module.css";

type Props = {
  categories: Pick<CategoryItem, "slug" | "name" | "icon">[];
  isAuthenticated: boolean;
  hasAdminAccess: boolean;
  sellerCta: SellerCta | null;
  unreadNotifications: number;
};

export default function MobileNavigation({
  categories,
  isAuthenticated,
  hasAdminAccess,
  sellerCta,
  unreadNotifications,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const desktop = window.matchMedia("(min-width: 992px)");
    const resize = () => { if (desktop.matches) close(); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("popstate", close);
    desktop.addEventListener("change", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("popstate", close);
      desktop.removeEventListener("change", resize);
    };
  }, [open]);

  const links = [
    { href: "/", label: "Accueil", icon: "bi bi-house" },
    { href: "/boutique", label: "Boutique", icon: "bi bi-shop-window" },
    { href: "/mon-compte", label: "Mon compte", icon: "bi bi-person-circle" },
    {
      href: isAuthenticated ? "/favoris" : "/mon-compte?retour=/favoris",
      label: "Favoris", icon: "bi bi-heart",
    },
    ...(isAuthenticated ? [{ href: "/notifications", label: "Notifications", icon: "bi bi-bell", count: unreadNotifications }] : []),
    { href: "/contact", label: "Contact", icon: "bi bi-chat-dots" },
    ...(sellerCta ? [sellerCta] : []),
    ...(hasAdminAccess ? [{ href: "/admin", label: "Administration", icon: "bi bi-shield-lock" }] : []),
  ];

  return (
    <div
      className={styles.root}
      ref={rootRef}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          menuButtonRef.current?.focus();
          setOpen(false);
        }
      }}
    >
      <div className={styles.controls}>
        <CartIcon />
        <button
          type="button"
          className={styles.toggle}
          ref={menuButtonRef}
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(!open)}
        >
          <i className={`bi ${open ? "bi-x-lg" : "bi-list"}`} aria-hidden="true" />
        </button>
      </div>
      <nav id="mobile-menu" className={styles.panel} hidden={!open} aria-label="Navigation mobile">
        <details className={styles.categories}>
          <summary>
            <i className="bi bi-grid" aria-hidden="true" />
            Catégories
            <i className={`bi bi-chevron-down ${styles.chevron}`} aria-hidden="true" />
          </summary>
          <ul className={styles.categoryLinks}>
            <li>
              <Link href="/categories" onNavigate={() => setOpen(false)}>
                Toutes les catégories
              </Link>
            </li>
            {categories.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/boutique?category=${encodeURIComponent(category.slug)}`}
                  onNavigate={() => setOpen(false)}
                >
                  <i className={category.icon} aria-hidden="true" />
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
        <ul className={styles.links}>
          {links.map((link) => (
            <li key={link.label}>
              <Link
                href={link.href}
                aria-current={pathname === link.href ? "page" : undefined}
                onNavigate={() => setOpen(false)}
              >
                <i className={link.icon} aria-hidden="true" />
                <span>{link.label}</span>
                {"count" in link && typeof link.count === "number" && link.count > 0 && (
                  <span className={styles.count}>{link.count > 99 ? "99+" : link.count}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
