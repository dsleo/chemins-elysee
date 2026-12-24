import Link from "next/link";
import "./site-footer.css";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <strong>Les chemins de l’Élysée</strong>
          <p>Des campagnes fictives. Ni un sondage, ni une prévision.</p>
        </div>
        <nav aria-label="Pied de page">
          <Link href="/methode">Comment ça marche</Link>
          <Link href="/about">À propos et corrections</Link>
        </nav>
      </div>
    </footer>
  );
}
