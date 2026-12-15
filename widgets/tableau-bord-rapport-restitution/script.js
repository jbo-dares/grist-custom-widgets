// Restitution du rapport budgétaire. Table : Op_rapport_montants, accès « lecture de la table ».
// Dépend de common/grist-commun.js (objet Commun).
const { fmt, court, esc, moisLong, NON_RATTACHE } = Commun;
const $ = id => document.getElementById(id);

const REQUIS = ['Nature', 'Exercice', 'Trimestre', 'Statut', 'Montant', 'Montant_precedent', 'Ecart',
                'Mois_rapport', 'Mois_precedent', 'Projet_intitule', 'Chef_de_projet',
                'Libelle', 'Num_ej', 'Prestataire', 'Marche', 'Cle_prestation'];
const NATURES = ['AE', 'CP'];
const STATUTS = ['consommé', 'validé', 'programmé'];
const ORDRE_LECTURE = ['programmé', 'validé', 'consommé'];
const CL = { 'consommé': 'c', 'validé': 'v', 'programmé': 'p' };
const BADGE = { 'programmé': ['b-prog', 'Programmé'], 'validé': ['b-val', 'Validé'], 'consommé': ['b-cons', 'Consommé'] };

const vide = () => ({ 'consommé': 0, 'validé': 0, 'programmé': 0 });
const total = s => s['consommé'] + s['validé'] + s['programmé'];
const pctCons = s => (total(s) ? Math.round(100 * s['consommé'] / total(s)) : 0);
const nomProjet = r => r.Projet_intitule || NON_RATTACHE;
function ajouter(s, r) { if (s && r.Statut in s) s[r.Statut] += r.Montant || 0; }

// Barre de répartition consommé / validé / programmé (proportions du total).
function barre(s) {
  const t = total(s);
  if (!t) return '<div class="bar"></div>';
  const titre = STATUTS.map(st => `${st} ${fmt.format(s[st])}`).join(' · ');
  return `<div class="bar" title="${titre}">${STATUTS.map(st =>
    s[st] > 0 ? `<div class="${CL[st]}" style="width:${100 * s[st] / t}%"></div>` : '').join('')}</div>`;
}

function ecartHtml(e) {
  const html = NATURES.filter(n => Math.abs(e[n]) >= 1).map(n =>
    `<span class="badge ${e[n] > 0 ? 'b-hausse' : 'b-baisse'}">${n} ${e[n] > 0 ? '+' : ''}${court(e[n])}</span>`).join(' ');
  return html || '<span class="lbl">–</span>';
}

// Cumul AE / CP par clé, avec les écarts au rapport précédent.
function cumul(rows, cle) {
  const m = new Map();
  for (const r of rows) {
    const k = cle(r);
    if (!m.has(k)) m.set(k, { AE: vide(), CP: vide(), ecart: { AE: 0, CP: 0 } });
    const x = m.get(k);
    ajouter(x[r.Nature], r);
    if (r.Nature in x.ecart && typeof r.Ecart === 'number') x.ecart[r.Nature] += r.Ecart;
  }
  return m;
}
const tout = rows => cumul(rows, () => 1).get(1) || { AE: vide(), CP: vide(), ecart: { AE: 0, CP: 0 } };
const poids = x => total(x.AE) + total(x.CP);
const ordreProjets = ([a, x], [b, y]) =>
  (a === NON_RATTACHE) - (b === NON_RATTACHE) || poids(y) - poids(x);

let lignes = [];
const choix = { mois: null, exercice: null, projet: '*' };

grist.ready({ requiredAccess: 'read table' });
// 'normal' : toutes les colonnes de la table, y compris celles ajoutées après la création du widget.
grist.onRecords(rows => { lignes = rows; afficher(); }, { includeColumns: 'normal' });

function afficher() {
  const msg = Commun.alerteColonnes(lignes, REQUIS);
  $('alerte').innerHTML = msg ? `<div class="avert">${msg}</div>` : '';
  if (!lignes.length) { $('projets').innerHTML = '<p>Aucun montant à afficher.</p>'; return; }

  const moisDispo = [...new Set(lignes.map(r => r.Mois_rapport).filter(Boolean))].sort().reverse();
  if (!moisDispo.includes(choix.mois)) choix.mois = moisDispo[0];
  const duMois = lignes.filter(r => r.Mois_rapport === choix.mois);

  const exDispo = [...new Set(duMois.map(r => r.Exercice).filter(Boolean))].sort();
  const anRapport = Number(choix.mois.slice(0, 4));
  if (!exDispo.includes(choix.exercice)) {
    choix.exercice = exDispo.includes(anRapport) ? anRapport : exDispo[exDispo.length - 1];
  }
  const delExercice = duMois.filter(r => r.Exercice === choix.exercice);

  const projetsDispo = [...new Set(delExercice.map(nomProjet))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (choix.projet !== '*' && !projetsDispo.includes(choix.projet)) choix.projet = '*';
  const sel = choix.projet === '*' ? delExercice : delExercice.filter(r => nomProjet(r) === choix.projet);

  entete();
  selection(moisDispo, exDispo, projetsDispo, duMois);
  indicateurs(sel);
  saisonnalite(sel);
  synthese(sel);
  projets(sel);
}

function entete() {
  const titre = `Restitution du rapport budgétaire — ${moisLong(choix.mois)}`;
  Commun.entete(titre, [
    `Exercice ${choix.exercice}`,
    `Projet : ${choix.projet === '*' ? 'tous' : choix.projet}`,
  ], `${titre} (exercice ${choix.exercice})`);
}

function selection(moisDispo, exDispo, projetsDispo, duMois) {
  const opt = (v, cur, lib = v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(lib)}</option>`;
  // Montant_precedent vaut None sans rapport précédent, un nombre sinon.
  const compare = duMois.some(r => typeof r.Montant_precedent === 'number');
  const precedent = duMois.find(r => r.Mois_precedent)?.Mois_precedent;
  $('selection').innerHTML = `
    <label>Rapport <select id="f-mois">${moisDispo.map(m => opt(m, choix.mois)).join('')}</select></label>
    <label>Exercice <select id="f-ex">${exDispo.map(e => opt(e, choix.exercice)).join('')}</select></label>
    <label>Projet <select id="f-projet">${opt('*', choix.projet, 'Tous')}${projetsDispo.map(p => opt(p, choix.projet)).join('')}</select></label>
    <span class="compare">${compare
      ? `Écarts par rapport au rapport ${esc(precedent || 'précédent')}`
      : 'Premier rapport : pas de comparaison'}</span>`;
  $('f-mois').onchange = e => { choix.mois = e.target.value; afficher(); };
  $('f-ex').onchange = e => { choix.exercice = Number(e.target.value); afficher(); };
  $('f-projet').onchange = e => { choix.projet = e.target.value; afficher(); };
}

function indicateurs(sel) {
  const g = tout(sel);
  $('kpis').innerHTML = NATURES.map(n => {
    const s = g[n];
    return `<div class="kpi">
      <div class="lbl">${n} ${choix.exercice}</div>
      <div><span class="tot">${court(total(s))}</span> <span class="lbl">· ${pctCons(s)} % consommé</span></div>
      ${barre(s)}
      <div class="lbl">${ORDRE_LECTURE.map(st => `${st} ${court(s[st])}`).join(' · ')}</div></div>`;
  }).join('');
}

function pile(s, max) {
  const t = total(s);
  if (!t) return '<div class="pile" style="height:0"></div>';
  return `<div class="pile" style="height:${100 * t / max}%" title="${STATUTS.map(st => `${st} ${fmt.format(s[st])}`).join(' · ')}">${
    STATUTS.map(st => s[st] > 0 ? `<div class="${CL[st]}" style="height:${100 * s[st] / t}%"></div>` : '').join('')}</div>`;
}

// Histogramme AE / CP par trimestre, à l'échelle des lignes fournies.
function histogramme(rows) {
  const parT = cumul(rows.filter(r => r.Trimestre >= 1 && r.Trimestre <= 4), r => r.Trimestre);
  const max = Math.max(1, ...[...parT.values()].flatMap(x => NATURES.map(n => total(x[n]))));
  const [ra, rm] = choix.mois.split('-').map(Number);
  const enCours = choix.exercice === ra ? Math.ceil(rm / 3) : null;
  return `<div class="trims">${[1, 2, 3, 4].map(t => {
    const x = parT.get(t) || { AE: vide(), CP: vide() };
    return `<div class="trim">
      <div class="piles">${NATURES.map(n => pile(x[n], max)).join('')}</div>
      <div class="nat">${NATURES.map(n => `<span>${n}</span>`).join('')}</div>
      <div class="trim-lib">T${t}${t === enCours ? ' <span class="badge b-encours">en cours</span>' : ''}</div>
      <div class="lbl">${NATURES.map(n => `${n} ${court(total(x[n]))}`).join(' · ')}</div></div>`;
  }).join('')}</div>`;
}

function saisonnalite(sel) {
  const legende = ORDRE_LECTURE.map(st => `<span><i class="${CL[st]}"></i>${st}</span>`).join('');
  $('saison').innerHTML = `
    <div class="entete-bloc"><h2>Saisonnalité ${choix.exercice} — AE et CP par trimestre</h2><div class="legende">${legende}</div></div>
    ${histogramme(sel)}`;
}

function cellulesAvancement(x) {
  return NATURES.map(n => `<td class="num">${court(total(x[n]))}</td>
    <td>${barre(x[n])}<span class="lbl">${pctCons(x[n])} % consommé</span></td>`).join('');
}

function synthese(sel) {
  const liste = [...cumul(sel, nomProjet)].sort(ordreProjets);
  const g = tout(sel);
  const pied = liste.length > 1
    ? `<tfoot><tr><td>Total</td>${cellulesAvancement(g)}<td class="num">${ecartHtml(g.ecart)}</td></tr></tfoot>` : '';
  $('synthese').innerHTML = `
    <h2>Synthèse par enveloppe (projet × exercice ${choix.exercice})</h2>
    <table class="t cliquable">
      <colgroup><col style="width:26%"><col style="width:10%"><col style="width:20%"><col style="width:10%"><col style="width:20%"><col style="width:14%"></colgroup>
      <thead><tr><th>Enveloppe</th><th class="num">AE</th><th>Avancement AE</th><th class="num">CP</th><th>Avancement CP</th><th class="num">Écart</th></tr></thead>
      <tbody>${liste.map(([nom, x], i) => `<tr data-i="${i}">
        <td>${esc(nom)}</td>${cellulesAvancement(x)}<td class="num">${ecartHtml(x.ecart)}</td></tr>`).join('')}</tbody>
      ${pied}
    </table>`;
  $('synthese').querySelectorAll('tbody tr').forEach(tr => {
    tr.title = 'Afficher ce projet seul';
    tr.onclick = () => { choix.projet = liste[Number(tr.dataset.i)][0]; afficher(); };
  });
}

// Une prestation : cumuls AE/CP, écart, échéance (dernier trimestre non consommé).
function prestations(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = r.Cle_prestation;
    if (!m.has(k)) {
      m.set(k, { lib: r.Libelle, ej: r.Num_ej, presta: r.Prestataire, marche: r.Marche, id: r.id,
                 AE: vide(), CP: vide(), ecart: { AE: 0, CP: 0 }, compare: false, precedent: 0,
                 echeance: null, dernier: null });
    }
    const x = m.get(k);
    ajouter(x[r.Nature], r);
    if (r.Nature in x.ecart && typeof r.Ecart === 'number') x.ecart[r.Nature] += r.Ecart;
    if (typeof r.Montant_precedent === 'number') { x.compare = true; x.precedent += r.Montant_precedent; }
    const t = r.Exercice * 10 + r.Trimestre;
    if (r.Trimestre) {
      x.dernier = Math.max(x.dernier ?? t, t);
      if (r.Statut !== 'consommé') x.echeance = Math.max(x.echeance ?? t, t);
    }
  }
  return [...m.values()];
}

function lignePrestation(x) {
  const [ra, rm] = choix.mois.split('-').map(Number);
  const reste = s => s['programmé'] > 0 ? 'programmé' : s['validé'] > 0 ? 'validé' : null;
  const etape = reste({ 'programmé': x.AE['programmé'] + x.CP['programmé'],
                        'validé': x.AE['validé'] + x.CP['validé'] }) || 'consommé';
  const [cls, lib] = BADGE[etape];
  const t = x.echeance ?? x.dernier;
  const a = t ? Math.floor(t / 10) : null, q = t ? t % 10 : null;
  const retard = x.echeance && (a < ra || (a === ra && q * 3 <= rm));
  const nouveau = x.compare && x.precedent === 0;
  return `<tr data-id="${x.id}">
    <td><div class="lib">${esc(x.lib)}</div>
        <div class="lbl">${x.ej ? 'EJ ' + esc(x.ej) : '<span class="badge b-ej">sans EJ</span>'}</div></td>
    <td><span class="badge ${cls}">${lib}</span></td>
    ${NATURES.map(n => `<td>${total(x[n]) ? barre(x[n]) + `<span class="lbl">${court(total(x[n]))}</span>` : '<span class="lbl">–</span>'}</td>`).join('')}
    <td class="${retard ? 'retard' : ''}" title="${retard ? 'Trimestre écoulé, non consommé' : ''}">${t ? `T${q} ${a}` : '–'}</td>
    <td class="num">${nouveau ? '<span class="badge b-nouveau">nouveau</span>' : ecartHtml(x.ecart)}</td></tr>`;
}

function blocProjet(nom, rows, x) {
  const chef = rows.find(r => r.Chef_de_projet)?.Chef_de_projet;

  // Groupes marché + prestataire, triés par échéance ; prestations triées de même.
  const cle = p => p.echeance ?? p.dernier ?? 99999;
  const groupes = new Map();
  for (const p of prestations(rows)) {
    const g = `${p.marche || ''}|${p.presta || ''}`;
    if (!groupes.has(g)) groupes.set(g, []);
    groupes.get(g).push(p);
  }
  const blocs = [...groupes.values()]
    .map(ps => ps.sort((a, b) => cle(a) - cle(b) || String(a.lib).localeCompare(String(b.lib), 'fr')))
    .sort((a, b) => cle(a[0]) - cle(b[0]));

  return `<section class="projet${nom === NON_RATTACHE ? ' non-rattache' : ''}">
    <div class="entete-bloc">
      <div><h3>${esc(nom)}</h3>${chef ? `<div class="lbl">Chef de projet AMOA : ${esc(chef)}</div>` : ''}</div>
      <div class="lbl">${NATURES.map(n => `${n} <b>${court(total(x[n]))}</b> · ${pctCons(x[n])} % consommé`).join('<br>')}</div>
    </div>
    ${histogramme(rows)}
    ${blocs.map(ps => {
      const p = ps[0];
      const titre = [p.marche && `Marché ${p.marche}`, p.presta || 'Prestataire non renseigné'].filter(Boolean).join(' · ');
      const somme = n => ps.reduce((s, q) => s + total(q[n]), 0);
      return `<div class="groupe"><span>${esc(titre)}</span>
          <span class="groupe-info">${ps.length} prestation${ps.length > 1 ? 's' : ''} · AE ${court(somme('AE'))} · CP ${court(somme('CP'))}</span></div>
        <table class="t cliquable">
          <colgroup><col style="width:32%"><col style="width:11%"><col style="width:18%"><col style="width:18%"><col style="width:9%"><col style="width:12%"></colgroup>
          <thead><tr><th>Prestation</th><th>Étape</th><th>AE</th><th>CP</th><th>Échéance</th><th class="num">Écart</th></tr></thead>
          <tbody>${ps.map(lignePrestation).join('')}</tbody></table>`;
    }).join('')}
  </section>`;
}

function projets(sel) {
  const parP = new Map();
  sel.forEach(r => { const n = nomProjet(r); if (!parP.has(n)) parP.set(n, []); parP.get(n).push(r); });
  const totaux = cumul(sel, nomProjet);
  $('projets').innerHTML = [...totaux].sort(ordreProjets)
    .map(([nom, x]) => blocProjet(nom, parP.get(nom), x)).join('') || '<p>Aucun montant pour cette sélection.</p>';
  $('projets').querySelectorAll('tr[data-id]').forEach(tr => {
    tr.title = 'Sélectionner la ligne dans Grist';
    tr.onclick = () => grist.setCursorPos({ rowId: Number(tr.dataset.id) });
  });
}