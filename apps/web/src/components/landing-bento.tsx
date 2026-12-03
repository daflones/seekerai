import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

// Adapted from Magic UI's MIT-licensed Bento Grid. See THIRD_PARTY_NOTICES.md.
// Kept local so the landing can use its own theme, icons and accessible content.
export function BentoGrid({ children, className = "", ...props }: ComponentPropsWithoutRef<"div">) {
  return <div className={`lp-bento-grid ${className}`} {...props}>{children}</div>;
}

export function BentoCard({ name, description, Icon, background, children, className = "", ...props }: {
  name: ReactNode;
  description: ReactNode;
  Icon: ElementType;
  background: ReactNode;
} & Omit<ComponentPropsWithoutRef<"article">, "title">) {
  return <article className={`lp-bento-card ${className}`} {...props}>
    <div className="lp-bento-art" aria-hidden="true">{background}</div>
    <div className="lp-bento-copy"><span className="lp-bento-icon"><Icon size={20} aria-hidden="true" /></span><h3>{name}</h3><p>{description}</p>{children}</div>
  </article>;
}
