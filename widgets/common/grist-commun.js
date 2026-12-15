/* Utilitaires communs aux tableaux de bord du rapport budgétaire.
   À charger après grist-plugin-api.js et avant le script.js du widget.
   Expose un seul objet global : Commun. */
(function () {
  // Thème clair forcé : le thème sombre de Grist rendait les filtres illisibles.
  function themeClair() {
    const h = document.documentElement;
    h.setAttribute('data-fr-theme', 'light');
    h.setAttribute('data-fr-scheme', 'light');
    h.style.colorScheme = 'light';
  }
  themeClair();
  new MutationObserver(() => {
    if (document.documentElement.getAttribute('data-fr-theme') !== 'light') themeClair();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-fr-theme', 'data-fr-scheme', 'data-grist-theme', 'data-grist-appearance'],
  });

  const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

  // Montant abrégé : 1,2 M€, 45 k€, 800 €.
  function court(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' M€';
    if (a >= 1e3) return Math.round(v / 1e3).toLocaleString('fr-FR') + ' k€';
    return fmt.format(v);
  }

  const esc = s => String(s ?? '').replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // "2026-11" → "novembre 2026"
  function moisLong(m) {
    const [a, mo] = m.split('-').map(Number);
    return new Date(a, mo - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  }

  const dateFr = d => d.toLocaleDateString('fr-FR');

  // Message si des colonnes attendues ne parviennent pas au widget, sinon ''.
  function alerteColonnes(rows, requis) {
    const manquantes = rows.length ? requis.filter(c => !(c in rows[0])) : [];
    return manquantes.length
      ? `Colonnes introuvables : ${manquantes.map(c => `<code>${c}</code>`).join(', ')}. `
        + `Les rendre visibles dans le widget (panneau de droite, colonnes masquées), `
        + `ou vérifier qu'elles existent dans la table avec cet identifiant exact.`
      : '';
  }

  // Titre, sous-titre suivi de la date d'édition, et nom proposé pour le PDF.
  function entete(titre, details, nomPdf = titre) {
    const edite = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    document.getElementById('titre').textContent = titre;
    document.getElementById('sous-titre').textContent =
      [...details, `Édité le ${edite}`].filter(Boolean).join(' · ');
    document.title = nomPdf;
  }

  // Bouton d'export : branché dès que la page est construite.
  function brancherImpression() {
    const bouton = document.getElementById('imprimer');
    if (bouton) bouton.onclick = () => window.print();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancherImpression);
  else brancherImpression();

  window.Commun = {
    fmt, court, esc, moisLong, dateFr, alerteColonnes, entete,
    // Doit rester identique au texte renvoyé par la formule Projet_intitule.
    NON_RATTACHE: 'Rubrique non rattachée',
  };
})();