import Link from "next/link";
import { BrandMark } from "./BrandMark";
import "./site.css";

export function SiteHeader({ active }: { active?: "home" | "paths" | "method" }) {
  const cur = (k: string) => (k === active ? { className: "active", "aria-current": "page" as const } : {});
  return (
    <header className="radar-header">
      <Link className="radar-brand" href="/" aria-label="Les chemins de l’Élysée, accueil">
        <span className="radar-brand-mark">
          <BrandMark />
        </span>
        <span>Les chemins de l’Élysée</span>
      </Link>
      <nav className="radar-nav" aria-label="Navigation principale">
        <Link {...cur("home")} href="/">Résultats</Link>
        <Link {...cur("paths")} href="/trajectoires">Trajectoires</Link>
        <Link {...cur("method")} href="/methode">Méthode</Link>
      </nav>
    </header>
  );
}
