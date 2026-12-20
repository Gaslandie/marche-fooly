"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function SearchForm({ query = "" }: { query?: string }) {
  return (
    <form className="mf-searchbar" role="search" action="/boutique" method="get">
      <input
        key={query}
        type="search"
        name="q"
        className="form-control"
        placeholder="Rechercher un produit"
        aria-label="Rechercher un produit"
        maxLength={100}
        defaultValue={query}
        enterKeyHint="search"
      />
      <button type="submit" aria-label="Rechercher">
        <i className="bi bi-search" aria-hidden="true" />
        <span className="d-none d-lg-inline">Rechercher</span>
      </button>
    </form>
  );
}

function CurrentSearch() {
  const pathname = usePathname();
  const params = useSearchParams();
  return <SearchForm query={pathname === "/boutique" ? params.get("q") ?? "" : ""} />;
}

export default function SearchBar() {
  return <Suspense fallback={<SearchForm />}><CurrentSearch /></Suspense>;
}
