import Link from "next/link";
import { SiteHeader } from "../components/SiteHeader";
import "../components/events/event-pages.css";
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="news-page" id="contenu">
        <div className="about-content">
          <span className="news-kicker">PAGE INTROUVABLE</span>
          <h1>Cette page n’est pas disponible.</h1>
          <p>
            <Link href="/">Voir les résultats</Link> · <Link href="/trajectoires">Explorer les trajectoires</Link>
          </p>
        </div>
      </main>
    </>
  );
}
