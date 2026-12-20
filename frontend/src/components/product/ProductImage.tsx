"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type Props = Omit<ImageProps, "src"> & {
  src: string;
  mobileSrc?: string;
  responsiveThumb?: boolean;
};

const mediaPath = /\/api\/media\/images\/[a-f0-9]{24}(?:\?v=[a-z0-9._-]{1,120})?$/i;

export default function ProductImage({ mobileSrc, responsiveThumb, ...props }: Props) {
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
  if (!firstTry || !hasAlternative) return image;
  return (
    <picture className="position-absolute top-0 start-0 w-100 h-100">
      {thumb ? (
        <source sizes={props.sizes} srcSet={`${small} 320w, ${prefix}384 384w, ${props.src} 480w`} />
      ) : (
        <source media="(max-width: 540px)" srcSet={small} />
      )}
      {image}
    </picture>
  );
}
