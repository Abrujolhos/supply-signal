import { BRAND } from "@/lib/branding";

/**
 * Product mark. Default: a signal line that ends in a decision point, drawn in the accent colour
 * (same drawing as app/icon.svg). With "logo" set in branding.json, that image is shown instead.
 */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  if (BRAND.logo) {
    // a plain <img>: the app is a static export and the logo is a local file under public/
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={BRAND.logo} alt="" aria-hidden className={`${className} object-contain`} />;
  }
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden focusable="false">
      <rect width="32" height="32" rx="7" className="fill-white/10" />
      <path d="M5 21h5l4-11 5 15 3-8h5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="27" cy="17" r="2.6" fill="var(--color-brand-on-dark)" />
    </svg>
  );
}
