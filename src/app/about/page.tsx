import Link from "next/link";
import { SiteHeader } from "../../components/SiteHeader";
import "../../components/events/event-pages.css";
import { pageMetadata } from "../../lib/metadata";
import { contactEmail, publicRelease, publisher } from "../../lib/siteConfig";

export const metadata = pageMetadata(
  "À propos, sources et corrections",
  "Notre démarche éditoriale, les sources et les moyens de signaler une erreur.",
);

export default function AboutPage() {
  return (
    <>
    <SiteHeader />
    <main className="news-page" id="contenu">
      <article className="about-content">
        <h1>
          À propos de <em>Les chemins de l’Élysée.</em>
        </h1>
        <p>
          Nous simulons des milliers de campagnes présidentielles à partir des sondages publiés et
          d’événements fictifs, pour montrer l’éventail des issues possibles. Ce n’est ni un sondage,
          ni une prévision.
        </p>
        {!publicRelease && !publisher && (
          <p className="preview-note">
            Ce site est en préparation. Les informations de l’éditeur et le contact public seront
            complétés avant son ouverture.
          </p>
        )}
        <section className="about-compact-section">
          <h2>Publication et sources</h2>
          <p>
            {publisher
              ? `Éditeur : ${publisher}. `
              : "Les chemins de l’Élysée est un projet de simulation. "}
            Les sondages de 2027 proviennent de{" "}
            <a href="https://sondax.fr">Sondax</a> ; la construction des simulations est expliquée
            dans la <Link href="/methode">méthode</Link>.
          </p>
          {contactEmail && (
            <p>
              Contact : <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
            </p>
          )}
        </section>
        <section id="corrections" className="about-compact-section">
          <h2>Signaler une erreur</h2>
          <p>
            Indiquez la page, le passage concerné et, si possible, une source
            originale permettant de le vérifier.
          </p>
          {contactEmail ? (
            <p>
              <a
                className="text-action"
                href={`mailto:${contactEmail}?subject=${encodeURIComponent("Correction — Les chemins de l’Élysée")}`}
              >
                Contacter l’éditeur
              </a>
            </p>
          ) : (
            <p>Le contact de correction sera publié ici lors de l’ouverture publique.</p>
          )}
        </section>
        <section id="confidentialite" className="about-compact-section">
          <h2>Confidentialité</h2>
          <p>
            Le site ne demande pas de compte. L’année choisie reste dans l’adresse de la page, sans
            profil utilisateur ni outil de suivi. Les sites sources appliquent leurs propres règles.
          </p>
        </section>
      </article>
    </main>
    </>
  );
}
