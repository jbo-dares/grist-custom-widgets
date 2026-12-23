// Qualité du rapport budgétaire. Table : Ref_rapports, accès « lecture de la table ».
// Dépend de common/grist-commun.js (objet Commun) et de la colonne formule Ref_rapports.Qualite.
const { court, esc, moisLong, dateFr } = Commun;
const $ = id => document.getElementById(id);

const REQUIS = ['Mois_concerne', 'Statut', 'Importe_le', 'Version_parser', 'Alertes', 'Qualite'];
const INCOH = {
  cp_sans_ej:   { lib: 'CP consommé sans EJ', cls: 'b-ko' },
  conso_baisse: { lib: 'Consommé en baisse', cls: 'b-ko' },
  ej_double:    { lib: 'EJ en double', cls: 'b-av' },
};
const STATUT_CLS = { 'importé': 'b-ok', 'rejeté': 'b-ko' };
const VIDE = { rubriques: [], incoherences: [], sans_ej: [] };

let lignes = [];
const choix = { mois: null };

grist.ready({ requiredAccess: 'read table' });
grist.onRecords(rows => { lignes = rows; afficher(); });

function lireQualite(r) {
  try { return r && r.Qualite ? JSON.parse(r.Qualite) : null; } catch { return null; }
}
const lignesAlertes = r => String(r.Alertes || '').split('\n').map(s => s.trim()).filter(Boolean);
const somme = (l, cle) => l.reduce((s, x) => s + (x[cle] || 0), 0);
function dateGrist(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v < 1e11 ? v * 1000 : v);
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
const aTraiter = q => q.rubriques.length + q.incoherences.length;

function afficher() {
  const msg = Commun.alerteColonnes(lignes, REQUIS);
  $('alerte').innerHTML = msg ? `<div class="avert">${msg}</div>` : '';

  // Rapports datés, du plus récent au plus ancien (à mois égal, la ligne la plus récente).
  const rapports = lignes.filter(r => r.Mois_concerne)
    .sort((a, b) => b.Mois_concerne.localeCompare(a.Mois_concerne) || b.id - a.id);
  if (!rapports.length) { $('details').innerHTML = '<p class="vide">Aucun rapport daté.</p>'; return; }

  const moisDispo = [...new Set(rapports.filter(r => lireQualite(r)).map(r => r.Mois_concerne))];
  if (!moisDispo.includes(choix.mois)) choix.mois = moisDispo[0] || rapports[0].Mois_concerne;
  const r = rapports.find(x => x.Mois_concerne === choix.mois);
  const q = lireQualite(r) || VIDE;

  entete(r);
  selection(moisDispo, q);
  indicateurs(r, q);
  details(r, q);
  historique(rapports);
}

function entete(r) {
  const imp = dateGrist(r.Importe_le);
  Commun.entete(`Qualité du rapport — ${moisLong(r.Mois_concerne)}`, [
    imp ? `Importé le ${dateFr(imp)}` : `Statut : ${r.Statut || 'inconnu'}`,
    r.Version_parser ? `parseur ${r.Version_parser}` : null,
  ]);
}

function selection(moisDispo, q) {
  const n = aTraiter(q);
  $('selection').innerHTML = `
    <label>Rapport <select id="f-mois">${moisDispo.map(m =>
      `<option value="${esc(m)}"${m === choix.mois ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <span class="info">${n
      ? `<span class="badge b-av">${n} point${n > 1 ? 's' : ''} à traiter</span>`
      : '<span class="badge b-ok">Aucun point à traiter</span>'}</span>`;
  const f = $('f-mois');
  if (f) f.onchange = e => { choix.mois = e.target.value; afficher(); };
}

function indicateurs(r, q) {
  const types = [...new Set(q.incoherences.map(i => INCOH[i.type]?.lib || i.type))];
  const carte = (cls, titre, valeur, detail) => `<div class="kpi ${cls}">
    <div class="lbl">${titre}</div><div class="tot">${valeur}</div><div class="lbl">${detail || '&nbsp;'}</div></div>`;
  $('kpis').innerHTML = [
    carte(q.rubriques.length ? 'ko' : 'ok', 'Rubriques non rattachées', q.rubriques.length,
      q.rubriques.length ? `AE ${court(somme(q.rubriques, 'AE'))} · CP ${court(somme(q.rubriques, 'CP'))}` : ''),
    carte(q.incoherences.length ? 'av' : 'ok', 'Incohérences', q.incoherences.length, esc(types.join(', ').toLowerCase())),
    carte('neutre', "Alertes d'extraction", lignesAlertes(r).length,
      r.Statut === 'importé' ? "acceptées à l'import" : esc(r.Statut || '')),
    carte('neutre', 'Sans EJ depuis 3 rapports ou plus', q.sans_ej.length,
      q.sans_ej.length ? `AE non consommées ${court(somme(q.sans_ej, 'AE'))}` : ''),
  ].join('');
}

function details(r, q) {
  const rubriques = q.rubriques.length ? `
    <table class="t">
      <colgroup><col style="width:40%"><col style="width:18%"><col style="width:14%"><col style="width:14%"><col style="width:14%"></colgroup>
      <thead><tr><th>Rubrique du rapport</th><th>Première apparition</th><th class="num">AE</th><th class="num">CP</th><th class="num">Prestations</th></tr></thead>
      <tbody>${q.rubriques.map(x => `<tr><td>${esc(x.rubrique)}</td><td>${esc(x.premiere || '–')}</td>
        <td class="num">${court(x.AE)}</td><td class="num">${court(x.CP)}</td><td class="num">${esc(x.prestations)}</td></tr>`).join('')}</tbody>
    </table>
    <p class="lbl">À rattacher dans Lien_rubriques_projets : un projet, ou un motif hors projet.</p>`
    : '<p class="vide">Toutes les rubriques sont rattachées.</p>';

  const incoherences = q.incoherences.length
    ? q.incoherences.map(i => `<div class="inc"><span class="badge ${INCOH[i.type]?.cls || 'b-neutre'}">${esc(INCOH[i.type]?.lib || i.type)}</span>
        <span>${i.lib ? `<span class="lib">${esc(i.lib)}</span> · ${esc(i.projet)} · ` : ''}${esc(i.texte)}</span></div>`).join('')
    : '<p class="vide">Aucune incohérence détectée.</p>';

  const sansEj = q.sans_ej.length ? `
    <table class="t">
      <colgroup><col style="width:44%"><col style="width:30%"><col style="width:12%"><col style="width:14%"></colgroup>
      <thead><tr><th>Prestation</th><th>Projet</th><th class="num">Rapports</th><th class="num">AE non consommées</th></tr></thead>
      <tbody>${q.sans_ej.map(x => `<tr><td>${esc(x.lib)}</td><td>${esc(x.projet)}</td>
        <td class="num">${esc(x.rapports)}</td><td class="num">${court(x.AE)}</td></tr>`).join('')}</tbody>
    </table>`
    : '<p class="vide">Aucune prestation sans EJ depuis 3 rapports ou plus.</p>';

  const al = lignesAlertes(r);
  const alertes = al.length
    ? `<ul class="alertes-texte">${al.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`
    : '<p class="vide">Aucune alerte.</p>';

  $('details').innerHTML = `
    <section class="bloc"><h2>Rubriques à rattacher à un projet</h2>${rubriques}</section>
    <section class="bloc"><h2>Incohérences dans le rapport</h2>${incoherences}</section>
    <section class="bloc"><h2>Prestations sans EJ depuis 3 rapports ou plus</h2>${sansEj}</section>
    <section class="bloc"><h2>Alertes d'extraction</h2>${alertes}</section>`;
}

function historique(rapports) {
  $('historique').innerHTML = `
    <h2>Historique des imports</h2>
    <table class="t cliquable historique">
      <colgroup><col style="width:14%"><col style="width:16%"><col style="width:18%"><col style="width:14%"><col style="width:19%"><col style="width:19%"></colgroup>
      <thead><tr><th>Rapport</th><th>Statut</th><th>Importé le</th><th class="num">Alertes</th>
        <th class="num">Non rattachées</th><th class="num">Incohérences</th></tr></thead>
      <tbody>${rapports.map(r => {
        const q = lireQualite(r);
        const imp = dateGrist(r.Importe_le);
        const nr = q ? q.rubriques.length : null;
        return `<tr data-id="${r.id}" data-mois="${esc(r.Mois_concerne)}"${r.Mois_concerne === choix.mois ? ' class="courant"' : ''}>
          <td>${esc(r.Mois_concerne)}</td>
          <td><span class="badge ${STATUT_CLS[r.Statut] || 'b-av'}">${esc(r.Statut || '–')}</span></td>
          <td>${imp ? dateFr(imp) : '–'}</td>
          <td class="num">${lignesAlertes(r).length}</td>
          <td class="num${nr ? ' rouge' : ''}">${nr ?? '–'}</td>
          <td class="num">${q ? q.incoherences.length : '–'}</td></tr>`;
      }).join('')}</tbody>
    </table>`;
  $('historique').querySelectorAll('tr[data-id]').forEach(tr => {
    tr.title = 'Afficher ce rapport';
    tr.onclick = () => {
      if (lireQualite(lignes.find(r => r.id === Number(tr.dataset.id)))) choix.mois = tr.dataset.mois;
      grist.setCursorPos({ rowId: Number(tr.dataset.id) });
      afficher();
    };
  });
}