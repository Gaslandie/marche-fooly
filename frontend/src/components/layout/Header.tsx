import Image from "next/image";
import Link from "next/link";
import CartIcon from "@/components/cart/CartIcon";
import SearchBar from "@/components/common/SearchBar";
import TopBar from "@/components/layout/TopBar";
import MobileNavigation from "@/components/layout/MobileNavigation";
import { siteConfig } from "@/config/site";
import { hasBackOfficeAccess } from "@/lib/admin";
import { getSellerCta } from "@/lib/sellerCta";
import type { SellerCtaStatus } from "@/lib/sellerCta";
import type { AuthUser } from "@/types/auth";
import type { CategoryItem } from "@/types/catalog";

const navLinks = [
  { href: "/", label: "Accueil" },
  { href: "/boutique", label: "Boutique" },
  { href: "/categories", label: "Catégories" },
] as const;

type HeaderProps = {
  categories: CategoryItem[];
  user: AuthUser | null;
  sellerStatus: SellerCtaStatus;
  showSellerEntry: boolean;
  unreadNotifications: number;
};

export default function Header({
  categories,
  user,
  sellerStatus,
  showSellerEntry,
  unreadNotifications,
}: HeaderProps) {
  const hasAdminAccess = user ? hasBackOfficeAccess(user.role) : false;
  const sellerCta = showSellerEntry ? getSellerCta(sellerStatus) : null;
  const available = categories.filter((category) => category.productCount > 0);

  return (
    <header className="mf-header">
      <div className="container">
        <div className="mf-header-row">
          <Link href="/" className="mf-header-brand d-inline-flex align-items-center gap-2">
            <span className="mf-logo-mark">
              <Image
                src="/images/logo/marche-fooly-logo.jpeg"
                alt={`Logo ${siteConfig.name}`}
                width={48}
                height={48}
                style={{ display: "block" }}
                loading="eager"
              />
            </span>
            <div>
              <strong className="mf-brand-name d-block lh-1">
                {siteConfig.name}
              </strong>
              <span className="small" style={{ color: "var(--mf-muted)", fontWeight: 700 }}>
                {siteConfig.slogan}
              </span>
            </div>
          </Link>

          <div className="mf-header-search">
            <SearchBar />
          </div>

          <div className="d-none d-lg-flex align-items-center gap-2">
            {user && (
              <Link
                href="/notifications"
                className="mf-icon-link"
                aria-label={
                  unreadNotifications > 0
                    ? `${unreadNotifications} notifications non lues`
                    : "Notifications"
                }
              >
                <i className="bi bi-bell" aria-hidden="true"></i>
                {unreadNotifications > 0 && (
                  <span className="mf-icon-badge">
                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                  </span>
                )}
              </Link>
            )}
            <Link
              href={user ? "/favoris" : "/mon-compte?retour=/favoris"}
              className="mf-icon-link"
              aria-label="Mes favoris"
            >
              <i className="bi bi-heart" aria-hidden="true"></i>
            </Link>
            <CartIcon />
            <Link href="/mon-compte" className="mf-icon-link" aria-label="Mon compte">
              <i className="bi bi-person-circle" aria-hidden="true"></i>
            </Link>
          </div>
          <MobileNavigation
            categories={available.map(({ slug, name, icon }) => ({ slug, name, icon }))}
            isAuthenticated={Boolean(user)}
            hasAdminAccess={hasAdminAccess}
            sellerCta={sellerCta}
            unreadNotifications={unreadNotifications}
          />
        </div>

        <nav className="mf-nav d-none d-lg-flex" aria-label="Navigation principale">
          <div className="mf-nav-links">
            {navLinks.map(({ href, label }) => (
              <Link key={href} href={href}>{label}</Link>
            ))}
            {available.slice(0, 2).map(({ slug, name }) => (
              <Link key={slug} href={`/boutique?category=${encodeURIComponent(slug)}`}>{name}</Link>
            ))}
            {hasAdminAccess && <Link href="/admin">Administration</Link>}
          </div>
          <TopBar seller={sellerCta} />
        </nav>
      </div>
    </header>
  );
}
