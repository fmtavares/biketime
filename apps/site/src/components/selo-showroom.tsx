import type { ReactNode } from "react";

/**
 * Selo amarelo da vitrine, no mesmo formato do desconto “-X% OFF”.
 * Usado para Esgotado, Vendida e outros avisos curtos do showroom.
 */
export function SeloShowroom({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold tracking-wide text-primary-foreground ${className}`}
    >
      {children}
    </span>
  );
}
