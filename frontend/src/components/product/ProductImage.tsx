"use client";

import Image, { type ImageProps } from "next/image";
import { useCallback, useState, type ReactNode } from "react";

type Props = Omit<ImageProps, "src"> & {
  src: string;
  mobileSrc?: string;
  responsiveThumb?: boolean;
  deferUntilNear?: boolean;
};

const mediaPath = /\/api\/media\/images\/[a-f0-9]{24}(?:\?v=[a-z0-9._-]{1,120})?$/i;

// Le chargement différé natif peut anticiper plusieurs écrans de photos.
// La grille réserve déjà le cadre pour que l’arrivée de l’image ne décale rien.
function NearViewport({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const observe = useCallback((node: HTMLSpanElement | null) => {
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReady(true);
    }, { rootMargin: "360px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (ready) return children;
  return (
    <span ref={observe} className="position-absolute top-0 start-0 w-100 h-100">
      <noscript>{children}</noscript>
    </span>
  );
}

export default function ProductImage({ mobileSrc, responsiveThumb, deferUntilNear, ...props }: Props) {
  const [failure, setFailure] = useState<{ original: string; retry: string | null } | null>(null);
  const firstTry = failure?.original !== props.src;
  const src = firstTry ? props.src : failure.retry;
  if (!src) {
    return <span className="d-flex w-100 h-100 align-items-center justify-content-center text-secondary"
      role="img" aria-label={props.alt ? "Image indisponible · " + props.alt : "Image indisponible"}>
      <i className="bi bi-image" aria-hidden="true" />
    </span>;
  }
  const thumb = responsiveThumb && mediaPath.test(props.src);
  const prefix = `${props.src}${props.src.includes("?") ? "&" : "?"}w=`;
  const small = thumb ? `${prefix}320` : mobileSrc;
  const hasAlternative = small && small !== props.src;
  const image = (
    <Image {...props} src={src} alt={props.alt} unoptimized={!src.startsWith("/images/")}
      onError={({ currentTarget }) => {
        // Un seul nouvel essai, avec une autre taille, même si le grand format échoue.
        const retry = firstTry && hasAlternative
          ? (currentTarget.currentSrc === currentTarget.src ? small : props.src)
          : null;
        setFailure({ original: props.src, retry });
      }} />
  );
  const picture = firstTry && hasAlternative ? (
    <picture className="position-absolute top-0 start-0 w-100 h-100">
      {thumb ? (
        <source sizes={props.sizes} srcSet={`${small} 320w, ${prefix}384 384w, ${props.src} 480w`} />
      ) : (
        <source media="(max-width: 540px)" srcSet={small} />
      )}
      {image}
    </picture>
  ) : image;
  return deferUntilNear ? <NearViewport>{picture}</NearViewport> : picture;
}
