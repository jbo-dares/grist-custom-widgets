// Évolution du budget global ou d'un projet, rapport après rapport. Table : Op_rapport_montants, accès « lecture de la table ».
// Dépend de common/grist-commun.js (objet Commun).
const { fmt, court, esc, moisLong, NON_RATTACHE } = Commun;
const $ = id => document.getElementById(id);

const REQUIS = ['Nature', 'Exercice', 'Trimestre', 'Statut', 'Montant', 'Mois_rapport', 'Projet_intitule',
                'Chef_de_projet', 'Libelle', 'Num_ej', 'Prestataire', 'Cle_prestation', 'Cle_lib'];
// Facultative : les commentaires s'affichent si la colonne existe et est visible dans le widget.
const COL_COMMENTAIRES = 'Commentaires';
const NATURES = ['AE', 'CP'];
const STATUTS = ['consommé', 'validé', 'programmé'];
const MAX_MOIS = 12;  // mois du calendrier affichés dans les chronologies
const INITIALES = 'JFMAMJJASOND';
const TOUS = '*';     // valeur « tous les projets » du sélecteur
const MAX_COMS = 5;   // commentaires cités dans une info-bulle de la vue globale

const EVT = {
  conso:       { lib: 'Consommé en baisse', cls: 'j-c' },
  hausse:      { lib: 'Hausse', cls: 'j-h' },
  baisse:      { lib: 'Baisse', cls: 'j-b' },
  decalage:    { lib: 'Décalage', cls: 'j-d' },
  nouveau:     { lib: 'Nouveau', cls: 'j-n' },
  disparu:     { lib: 'Disparu', cls: 'j-x' },
  ej:          { lib: 'EJ attribué', cls: 'j-e' },
  statut:      { lib: 'Changement de statut', cls: 'j-s' },
  commentaire: { lib: 'Commentaire', cls: 'j-m' },
};
const ORDRE_EVT = Object.keys(EVT);

const vide = () => ({ 'consommé': 0, 'validé': 0, 'programmé': 0 });
const total = s => s['consommé'] + s['validé'] + s['programmé'];
function ajouter(s, r) { if (s && r.Statut in s) s[r.Statut] += r.Montant || 0; }
const nomProjet = r => r.Projet_intitule || NON_RATTACHE;
const kEur = v => (v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(v) < 10000 ? 1 : 0 });
const moisCourt = m => `${m.slice(5)}/${m.slice(2, 4)}`;
const vueGlobale = () => choix.projet === TOUS;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const libEx = () => (choix.exercice === '*' ? 'tous exercices' : `exercice ${choix.exercice}`);
// Montant en gras, pour le distinguer des libellés dans le journal.
const gras = v => `<b>${court(v)}</b>`;
const detail = s => STATUTS.filter(st => Math.abs(s[st] || 0) >= 0.5)
  .map(st => `${st} ${gras(s[st])}`).join(', ') || gras(0);

let lignes = [];
// Les changements de statut (programmé → validé…) sont fréquents : masqués par défaut.
const choix = { projet: TOUS, exercice: '*', masques: new Set(['statut']) };
// Projets dépliés dans le journal de la vue globale (« mois|projet »), gardés d'un affichage à l'autre.
const deplies = new Set();

grist.ready({ requiredAccess: 'read table' });
grist.onRecords(rows => { lignes = rows; afficher(); });

function afficher() {
  const msg = Commun.alerteColonnes(lignes, REQUIS);
  $('alerte').innerHTML = msg ? `<div class="avert">${msg}</div>` : '';
  if (!lignes.length) { $('journal').innerHTML = '<p>Aucun montant à afficher.</p>'; return; }

  const projetsDispo = [...new Set(lignes.map(nomProjet))].sort((a, b) => a.localeCompare(b, 'fr'));
  // Un seul projet reçu (widget lié à une vue Ref_projets) : pas de vue globale.
  if (projetsDispo.length === 1 || (!vueGlobale() && !projetsDispo.includes(choix.projet))) {
    choix.projet = projetsDispo.length === 1 ? projetsDispo[0] : TOUS;
  }
  const duProjet = vueGlobale() ? lignes : lignes.filter(r => nomProjet(r) === choix.projet);

  const exDispo = [...new Set(duProjet.map(r => r.Exercice).filter(Boolean))].sort();
  if (choix.exercice !== '*' && !exDispo.includes(choix.exercice)) choix.exercice = '*';
  const sel = choix.exercice === '*' ? duProjet : duProjet.filter(r => r.Exercice === choix.exercice);

  // Tous les rapports reçus, même ceux où le projet n'apparaît plus : c'est ce qui révèle une disparition.
  const mois = [...new Set(lignes.map(r => r.Mois_rapport).filter(Boolean))].sort();

  // Calcul projet par projet, y compris en vue globale : mêmes changements que dans la vue de chaque projet.
  const parProjet = new Map();
  for (const r of sel) {
    const nom = nomProjet(r);
    (parProjet.get(nom) || parProjet.set(nom, []).get(nom)).push(r);
  }
  const projets = [...parProjet].map(([nom, rows]) => {
    const ident = identites(rows);
    return { nom, rows, ident, coms: lireTousCommentaires(rows, ident) };
  });

  // Lignes des chronologies : les projets en vue globale, sinon les prestations du projet.
  const cleLigne = vueGlobale() ? nomProjet : (projets[0]?.ident || (r => r.Cle_prestation));
  const comsParCellule = new Map();
  for (const p of projets) {
    for (const c of p.coms) {
      const k = `${vueGlobale() ? p.nom : c.prest}|${c.mois}`;
      (comsParCellule.get(k) || comsParCellule.set(k, []).get(k)).push(c);
    }
  }

  entete(duProjet, mois, projetsDispo);
  selection(projetsDispo, exDispo);
  courbes(sel, mois, exDispo);
  $('chrono-ae').innerHTML = chronologie(sel, mois, cleLigne, 'AE', comsParCellule);
  $('chrono-cp').innerHTML = chronologie(sel, mois, cleLigne, 'CP', comsParCellule);
  journal(projets, mois);
  brancherLignes();
}

// --- Variation sur un exercice -----------------------------------------------------

// Premier et dernier rapports d'un exercice : ceux de l'année de l'exercice. Si l'année n'a aucun
// rapport (exercice à venir), ceux où l'exercice figure. null s'il y en a moins de deux.
function bornes(ex, mois) {
  let l = mois.filter(m => m.startsWith(`${ex}-`));
  if (!l.length) {
    const cites = new Set(lignes.filter(r => r.Exercice === ex).map(r => r.Mois_rapport));
    l = mois.filter(m => cites.has(m));
  }
  return l.length > 1 ? { debut: l[0], fin: l[l.length - 1] } : null;
}

// Variation du prévu de a à b. Pas de pourcentage si le montant de départ est nul (ou négatif).
function variation(a, b, decimales = 0) {
  const cls = b - a > 1 ? 'c-h' : a - b > 1 ? 'c-b' : '';
  if (Math.abs(a) <= 1) return Math.abs(b) <= 1 ? { txt: '–', cls: '' } : { txt: 'nouveau', cls: 'c-n' };
  if (a < 0) return { txt: 'n. c.', cls };
  const txt = ((b - a) / a).toLocaleString('fr-FR',
    { style: 'percent', maximumFractionDigits: decimales, signDisplay: 'exceptZero' });
  return { txt, cls };
}

// Identité d'une prestation dans la durée : une prestation sans EJ qui en reçoit un
// garde la même identité (sa clé libellé devient la clé EJ), comme dans la formule Changements.
function identites(rows) {
  const libVersEj = new Map();
  for (const r of rows) {
    if (String(r.Cle_prestation).startsWith('ej:') && r.Cle_lib && !libVersEj.has(r.Cle_lib)) {
      libVersEj.set(r.Cle_lib, r.Cle_prestation);
    }
  }
  const ident = r => libVersEj.get(r.Cle_prestation) || r.Cle_prestation;
  ident.deCle = cle => libVersEj.get(cle) || cle;  // identité à partir d'une Cle_lib (commentaires)
  return ident;
}

function entete(duProjet, mois, projetsDispo) {
  const rapports = mois.length
    ? `Rapports de ${moisLong(mois[0])} à ${moisLong(mois[mois.length - 1])} (${mois.length})` : null;
  if (vueGlobale()) {
    const nb = projetsDispo.filter(p => p !== NON_RATTACHE && !p.startsWith('Hors projet')).length;
    Commun.entete(`Évolution du budget global — ${libEx()}`, [rapports, pluriel(nb, 'projet')]);
    return;
  }
  const chef = duProjet.find(r => r.Chef_de_projet)?.Chef_de_projet;
  Commun.entete(`Évolution du projet ${choix.projet} — ${libEx()}`, [
    rapports,
    chef ? `Chef de projet AMOA : ${chef}` : null,
  ]);
}

function selection(projetsDispo, exDispo) {
  const opt = (v, cur, lib = v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(lib)}</option>`;
  // Lié à une vue Ref_projets, le widget ne reçoit qu'un projet : pas de sélecteur.
  $('selection').innerHTML = `
    ${projetsDispo.length > 1
      ? `<label>Projet <select id="f-projet">${opt(TOUS, choix.projet, 'Tous les projets')}${projetsDispo.map(p => opt(p, choix.projet)).join('')}</select></label>` : ''}
    <label>Exercice <select id="f-ex">${opt('*', choix.exercice, 'Tous')}${exDispo.map(e => opt(e, choix.exercice)).join('')}</select></label>`;
  const fp = $('f-projet');
  if (fp) fp.onchange = e => { choix.projet = e.target.value; afficher(); };
  $('f-ex').onchange = e => { choix.exercice = e.target.value === '*' ? '*' : Number(e.target.value); afficher(); };
}

// --- Commentaires ----------------------------------------------------------------

function lireCommentaires(r) {
  const v = r[COL_COMMENTAIRES];
  if (!v || typeof v !== 'string') return [];
  try { const l = JSON.parse(v); return Array.isArray(l) ? l : []; } catch { return []; }
}

// Commentaires dédoublonnés, avec l'identité de leur prestation et le mois de leur rapport.
function lireTousCommentaires(rows, ident) {
  const parId = new Map();
  for (const r of rows) {
    for (const c of lireCommentaires(r)) {
      if (parId.has(c.id)) continue;
      parId.set(c.id, {
        ...c,
        mois: r.Mois_rapport,
        prest: c.cle ? ident.deCle(c.cle) : ident(r),
        lib: c.lib || r.Libelle,
        ej: c.sans_montant ? '' : r.Num_ej,
        rowId: r.id,
      });
    }
  }
  return [...parId.values()];
}

// --- Courbes ---------------------------------------------------------------------

// Prévu d'une nature dans un rapport.
const prevu = (rows, n, m) => rows.reduce((t, r) =>
  t + (r.Nature === n && r.Mois_rapport === m && r.Statut in vide() ? r.Montant || 0 : 0), 0);

// Variation du prévu entre le premier et le dernier rapport, pour l'exercice choisi ou pour chacun.
function variations(sel, mois, exDispo, n) {
  const exercices = choix.exercice === '*' ? exDispo : [choix.exercice];
  return exercices.map(ex => {
    const rows = sel.filter(r => r.Exercice === ex), ref = bornes(ex, mois);
    if (!ref) return `<div class="var"><b>${ex}</b> <span class="lbl">un seul rapport, pas de variation</span></div>`;
    const a = prevu(rows, n, ref.debut), b = prevu(rows, n, ref.fin), v = variation(a, b, 1);
    return `<div class="var"><b>${ex}</b> <span class="cel ${v.cls}">${v.txt}</span>
      <span class="lbl">prévu ${court(a)} → ${court(b)}, de ${moisLong(ref.debut)} à ${moisLong(ref.fin)}</span></div>`;
  }).join('');
}

function courbes(sel, mois, exDispo) {
  const cartes = NATURES.map(n => {
    const series = { prevu: [], vc: [], cons: [] };
    for (const m of mois) {
      const s = vide();
      sel.filter(r => r.Mois_rapport === m && r.Nature === n).forEach(r => ajouter(s, r));
      series.prevu.push(total(s));
      series.vc.push(s['validé'] + s['consommé']);
      series.cons.push(s['consommé']);
    }
    const der = mois.length - 1;
    const delta = series.prevu[der] - series.prevu[0];
    return `<div class="carte">
      <h2>${n} — ${libEx()}, rapport après rapport</h2>
      ${graphe(series, mois)}
      <div class="lbl">Dernier rapport : prévu ${court(series.prevu[der])}${choix.exercice === '*'
        ? ` (${delta >= 0 ? '+' : ''}${court(delta)} depuis ${moisLong(mois[0])})` : ''}
        · consommé ${court(series.cons[der])}</div>
      <div class="vars"><div class="lbl">Variation du prévu, du premier au dernier rapport de l'exercice</div>
        ${variations(sel, mois, exDispo, n)}</div></div>`;
  }).join('');
  $('courbes').innerHTML = `<div class="courbes">${cartes}</div>
    <div class="legende"><span><i class="prevu"></i>prévu (programmé + validé + consommé)</span>
      <span><i class="vc"></i>validé + consommé</span><span><i class="cons"></i>consommé</span></div>`;
}

// Pas de graduation « rond » (1, 2, 2,5 ou 5 × une puissance de 10) pour environ n intervalles.
function pasLisible(max, n = 4) {
  const brut = max / n, p = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 2.5, 5, 10].find(k => k * p >= brut) * p;
}

function graphe(series, mois) {
  const W = 300, H = 130, G = 40, D = 8, HAUT = 8, BAS = 20;
  const n = mois.length;
  const brut = Math.max(1, ...series.prevu, ...series.vc, ...series.cons);
  const pas = pasLisible(brut);
  const max = pas * Math.ceil(brut / pas);
  const x = i => (n === 1 ? (G + W - D) / 2 : G + i * (W - D - G) / (n - 1));
  const y = v => HAUT + (H - HAUT - BAS) * (1 - v / max);
  const pts = vals => vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const grille = [];
  for (let v = 0; v <= max + pas / 2; v += pas) {
    grille.push(`<line class="${v ? 'grille' : 'axe'}" x1="${G}" y1="${y(v).toFixed(1)}" x2="${W - D}" y2="${y(v).toFixed(1)}"/>
      <text x="${G - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${v ? court(v) : '0'}</text>`);
  }
  const saut = Math.ceil(n / 6);
  const etiquettes = mois.map((m, i) => (i % saut === 0 || i === n - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(moisCourt(m))}</text>` : '').join('');
  const points = series.cons.map((v, i) => `<circle class="cons" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.5">
    <title>${moisLong(mois[i])} : consommé ${fmt.format(v)}, prévu ${fmt.format(series.prevu[i])}</title></circle>`).join('');

  return `<svg class="graphe" viewBox="0 0 ${W} ${H}" role="img" aria-label="Montants rapport après rapport">
    ${grille.join('')}
    <polyline class="prevu" points="${pts(series.prevu)}"/>
    <polyline class="vc" points="${pts(series.vc)}"/>
    <polyline class="cons" points="${pts(series.cons)}"/>
    ${points}${etiquettes}</svg>`;
}

// --- Chronologies ------------------------------------------------------------------

// Mois du calendrier de debut à fin inclus, au format AAAA-MM.
function moisCalendaires(debut, fin) {
  const liste = [];
  let [a, m] = debut.split('-').map(Number);
  const [af, mf] = fin.split('-').map(Number);
  while (a < af || (a === af && m <= mf)) {
    liste.push(`${a}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; a++; }
  }
  return liste;
}

// Une ligne par projet (vue globale) ou par prestation, selon cleLigne.
function chronologie(rows, mois, cleLigne, n, comsParCellule) {
  const global = vueGlobale();
  const p = new Map();
  for (const r of rows) {
    if (r.Nature !== n || !r.Mois_rapport) continue;
    const id = cleLigne(r);
    if (!p.has(id)) p.set(id, { cle: id, vu: '', premier: r.Mois_rapport, periode: Infinity, mois: new Map() });
    const x = p.get(id);
    // Ordre chronologique : premier rapport où la prestation figure, puis première échéance.
    if (r.Mois_rapport < x.premier) x.premier = r.Mois_rapport;
    if (r.Exercice && r.Trimestre) x.periode = Math.min(x.periode, r.Exercice * 10 + r.Trimestre);
    // Libellé, EJ et prestataire du rapport le plus récent où la prestation figure.
    if (r.Mois_rapport >= x.vu) {
      Object.assign(x, { vu: r.Mois_rapport, lib: r.Libelle, ej: r.Num_ej, presta: r.Prestataire,
        chef: r.Chef_de_projet, id: r.id });
    }
    if (!x.mois.has(r.Mois_rapport)) x.mois.set(r.Mois_rapport, { t: 0, rep: new Map() });
    const c = x.mois.get(r.Mois_rapport);
    c.t += r.Montant || 0;
    const k = `${r.Exercice}-${r.Trimestre}`;
    c.rep.set(k, (c.rep.get(k) || 0) + (r.Montant || 0));
  }

  // Colonnes : mois du calendrier. Un mois sans rapport reprend le dernier rapport reçu.
  const calendrier = moisCalendaires(mois[0], mois[mois.length - 1]);
  const affiches = calendrier.slice(-MAX_MOIS);
  const estRapport = new Set(mois);
  const rapportEnVigueur = m => {
    let k = 0;
    for (let i = 0; i < mois.length && mois[i] <= m; i++) k = i;
    return k;
  };
  const i0 = rapportEnVigueur(affiches[0]);
  const depuis = mois[Math.max(0, i0 - 1)];  // pour montrer une disparition en début de fenêtre

  // Répartition par exercice, affichée au survol quand plusieurs exercices se cumulent.
  const parExercice = c => {
    const e = new Map();
    for (const [k, v] of c.rep) { const ex = k.split('-')[0]; e.set(ex, (e.get(ex) || 0) + v); }
    return e.size > 1 ? [...e].sort().map(([ex, v]) => `\ndont ${ex} : ${fmt.format(v)}`).join('') : '';
  };

  const cellule = m => {
    const i = rapportEnVigueur(m), r = mois[i];
    const rapportDuMois = estRapport.has(m);
    return x => {
      const c = x.mois.get(r), pr = i > 0 ? x.mois.get(mois[i - 1]) : null;
      // Commentaires saisis sur ce rapport : repère dans le coin, texte au survol.
      const cs = rapportDuMois ? comsParCellule.get(`${x.cle}|${m}`) : null;
      const cites = cs && global ? cs.slice(0, MAX_COMS) : cs || [];
      const note = cites.map(k => `\nCommentaire${global ? ` sur ${k.lib}` : ''} : « ${k.texte} »${k.auteur ? ` (${k.auteur})` : ''}`).join('')
        + (cs && cs.length > cites.length ? `\n… et ${pluriel(cs.length - cites.length, 'autre')}, voir le journal` : '');
      const td = cls => `<td class="${[cls, cs ? 'com-c' : ''].filter(Boolean).join(' ')}"`;
      if (!c) {
        return rapportDuMois && pr
          ? `${td('abs')}><span class="cel c-x" title="${esc(`${moisLong(m)} : disparu${note}`)}">×</span></td>`
          : `${td('abs')} title="${esc(`${moisLong(m)} : absent${note}`)}">–</td>`;
      }
      if (!rapportDuMois) {
        return `<td><span class="cel reporte" title="${esc(`${moisLong(m)} : ${fmt.format(c.t)}${parExercice(c)}\n(pas de rapport, valeur du rapport de ${moisLong(r)})`)}">${kEur(c.t)}</span></td>`;
      }
      let cls = '';
      if (i > 0 && !pr) cls = 'c-n';
      else if (pr && c.t - pr.t > 1) cls = 'c-h';
      else if (pr && pr.t - c.t > 1) cls = 'c-b';
      else if (pr && [...new Set([...c.rep.keys(), ...pr.rep.keys()])]
        .some(k => Math.abs((c.rep.get(k) || 0) - (pr.rep.get(k) || 0)) > 1)) cls = 'c-d';
      return `${td('')}><span class="cel ${cls}" title="${esc(`${moisLong(m)} : ${fmt.format(c.t)}${parExercice(c)}${note}`)}">${kEur(c.t)}</span></td>`;
    };
  };
  const cellules = affiches.map(cellule);

  // Projets : du plus gros montant au plus petit dans le dernier rapport. Prestations : ordre chronologique.
  const dernier = x => x.mois.get(mois[mois.length - 1])?.t || 0;
  const parNom = (a, b) => String(a.lib).localeCompare(String(b.lib), 'fr');
  const liste = [...p.values()]
    .map(x => (global ? { ...x, lib: x.cle } : x))
    .filter(x => [...x.mois.keys()].some(m => m >= depuis))
    .sort(global
      ? (a, b) => dernier(b) - dernier(a) || parNom(a, b)
      : (a, b) => a.premier.localeCompare(b.premier) || a.periode - b.periode || parNom(a, b));

  // Dernière colonne : variation entre le premier et le dernier rapport de l'exercice choisi.
  const ref = choix.exercice === '*' ? null : bornes(choix.exercice, mois);
  const celVar = (a, b) => {
    const v = variation(a, b);
    return `<td class="v"><span class="cel ${v.cls}" title="${esc(`${moisLong(ref.debut)} : ${fmt.format(a)}\n${moisLong(ref.fin)} : ${fmt.format(b)}`)}">${v.txt}</span></td>`;
  };

  // Total pour cette nature, mois par mois (égal à la courbe « prévu » aux mois de rapport).
  const totalRapport = r => [...p.values()].reduce((s, x) => s + (x.mois.get(r)?.t || 0), 0);
  const pied = affiches.map(m => {
    const i = rapportEnVigueur(m), t = totalRapport(mois[i]);
    if (!estRapport.has(m)) {
      return `<td><span class="cel reporte" title="${esc(`${moisLong(m)} : ${fmt.format(t)} (pas de rapport, total du rapport de ${moisLong(mois[i])})`)}">${kEur(t)}</span></td>`;
    }
    const pr = i > 0 ? totalRapport(mois[i - 1]) : null;
    const cls = pr === null ? '' : t - pr > 1 ? 'c-h' : pr - t > 1 ? 'c-b' : '';
    const ecart = pr === null ? '' : ` (${t - pr >= 0 ? '+' : ''}${fmt.format(t - pr)} depuis ${moisLong(mois[i - 1])})`;
    return `<td><span class="cel ${cls}" title="${esc(`${moisLong(m)} : ${fmt.format(t)}${ecart}`)}">${kEur(t)}</span></td>`;
  }).join('');

  const titre = `<div class="entete-bloc"><h2>Chronologie des ${n} — ${libEx()}, en k€</h2>
    <span class="lbl">${[
      global ? 'projets par montant décroissant' : null,
      calendrier.length > MAX_MOIS ? `${MAX_MOIS} derniers mois` : null,
      choix.exercice === '*' ? 'choisir un exercice pour la variation par ligne' : null,
    ].filter(Boolean).join(' · ')}</span></div>`;
  if (!liste.length) return `${titre}<p class="vide">Aucun montant ${n}.</p>`;

  const entetes = affiches.map((m, j) => {
    const mo = Number(m.slice(5));
    const an = j === 0 || mo === 1 ? `<span class="an">${m.slice(2, 4)}</span>` : '';
    return estRapport.has(m)
      ? `<th title="${moisLong(m)}">${INITIALES[mo - 1]}${an}</th>`
      : `<th class="sans-rapport" title="${moisLong(m)} : pas de rapport">${INITIALES[mo - 1]}${an}</th>`;
  }).join('');

  const legende = `<div class="legende-chrono lbl">Par rapport au rapport précédent :
    <span class="cel c-n">nouveau</span><span class="cel c-h">hausse</span>
    <span class="cel c-b">baisse</span><span class="cel c-d">décalage</span>
    <span class="item"><span class="cel c-x">×</span>disparu</span>
    <span class="item"><span class="abs-ex">–</span>absent</span>
    <span class="item"><span class="cel reporte">gris italique</span>mois sans rapport : montant repris du dernier rapport</span>
    <span class="item"><span class="com-ex"></span>commentaire (survoler la cellule)</span>
    ${ref ? `<span class="item"><b>Var.</b> de ${moisLong(ref.debut)} à ${moisLong(ref.fin)} (nouveau : 0 € au départ)</span>` : ''}</div>`;

  return `${titre}
    <table class="t chrono cliquable">
      <colgroup><col style="width:26%">${affiches.map(() => '<col>').join('')}${ref ? '<col style="width:8%">' : ''}</colgroup>
      <thead><tr><th class="l">${global ? 'Projet' : 'Prestation'}</th>${entetes}${ref ? `<th class="v" title="Du rapport de ${moisLong(ref.debut)} à celui de ${moisLong(ref.fin)}">Var.</th>` : ''}</tr></thead>
      <tbody>${liste.map(x => {
        // Libellé et EJ sur une ligne chacun ; le survol affiche le libellé complet, l'EJ et le prestataire.
        const sous = global ? x.chef || '' : x.ej ? `EJ ${x.ej}` : 'sans EJ';
        const infos = [x.lib, sous, global ? 'Cliquer pour ouvrir ce projet' : x.presta].filter(Boolean).join('\n');
        return `<tr ${global ? `data-projet="${esc(x.cle)}"` : `data-id="${x.id}"`}><td class="l" title="${esc(infos)}">
            <div class="lib-1">${esc(x.lib)}</div><div class="lbl">${esc(sous) || '&nbsp;'}</div></td>
          ${cellules.map(f => f(x)).join('')}${ref ? celVar(x.mois.get(ref.debut)?.t || 0, x.mois.get(ref.fin)?.t || 0) : ''}</tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td class="l"><div class="lib-1">Total ${n}</div></td>${pied}${ref ? celVar(totalRapport(ref.debut), totalRapport(ref.fin)) : ''}</tr></tfoot>
    </table>
    ${legende}`;
}

// --- Journal -------------------------------------------------------------------------

// Changements et commentaires d'un projet : un groupe par prestation et par rapport.
function changements({ nom, rows, ident, coms }, mois) {
  // Par rapport : montants regroupés par (prestation, nature, exercice, trimestre), comme Changements.
  const parMois = new Map(mois.map(m => [m, {
    cles: new Map(), libs: new Map(), prest: new Map(), ejs: new Map(), lignes: new Map(),
  }]));
  for (const r of rows) {
    const d = parMois.get(r.Mois_rapport);
    if (!d) continue;
    const id = ident(r);
    const k = `${id}|${r.Nature}|${r.Exercice}|${r.Trimestre}`;
    if (!d.cles.has(k)) d.cles.set(k, { id, n: r.Nature, ex: r.Exercice, tr: r.Trimestre, s: vide() });
    ajouter(d.cles.get(k).s, r);
    d.libs.set(id, r.Libelle);
    d.prest.set(id, r.Cle_prestation);
    d.lignes.set(id, r.id);
    if (r.Num_ej) d.ejs.set(id, r.Num_ej);
  }

  // Un groupe par prestation et par rapport : ses changements, puis ses commentaires.
  const groupes = new Map();
  const groupe = (m, id, info) => {
    const k = `${m}|${id}`;
    if (!groupes.has(k)) groupes.set(k, { projet: nom, mois: m, id, ...info, evts: [], coms: [] });
    return groupes.get(k);
  };
  const quand = c => esc(`${c.n} ${c.ex} T${c.tr}`);
  const periode = c => esc(`${c.ex} T${c.tr}`);
  const parPeriode = (a, b) => a.ex - b.ex || a.tr - b.tr;

  for (let i = 1; i < mois.length; i++) {
    const m = mois[i], A = parMois.get(mois[i - 1]), B = parMois.get(m);
    const info = id => ({
      lib: B.libs.get(id) || A.libs.get(id) || '?',
      ej: B.ejs.get(id) || A.ejs.get(id) || '',
      rowId: B.lignes.get(id) || A.lignes.get(id),
    });
    const ajout = (id, type, html) => groupe(m, id, info(id)).evts.push({ type, html });

    for (const [id, cle] of B.prest) {
      const avant = A.prest.get(id);
      if (String(cle).startsWith('ej:') && avant && !String(avant).startsWith('ej:')) {
        ajout(id, 'ej', `EJ <b>${esc(B.ejs.get(id) || '')}</b>`);
      }
    }

    const nouveaux = new Map(), disparus = new Map();
    for (const k of new Set([...A.cles.keys(), ...B.cles.keys()])) {
      const a = A.cles.get(k), b = B.cles.get(k), c = a || b;
      const ta = a ? total(a.s) : 0, tb = b ? total(b.s) : 0;
      const g = `${c.id}|${c.n}`;
      if ((a ? a.s['consommé'] : 0) - (b ? b.s['consommé'] : 0) > 1) {
        ajout(c.id, 'conso', `${quand(c)} : consommé ${gras(a.s['consommé'])} → ${gras(b ? b.s['consommé'] : 0)}`);
      }
      if (!a) (nouveaux.get(g) || nouveaux.set(g, []).get(g)).push(b);
      else if (!b) (disparus.get(g) || disparus.set(g, []).get(g)).push(a);
      else if (tb - ta > 1) ajout(c.id, 'hausse', `${quand(c)} : ${gras(ta)} → ${gras(tb)} (+${gras(tb - ta)})`);
      else if (ta - tb > 1) ajout(c.id, 'baisse', `${quand(c)} : ${gras(ta)} → ${gras(tb)} (-${gras(ta - tb)})`);
      else if (STATUTS.some(st => Math.abs(a.s[st] - b.s[st]) > 1)) {
        ajout(c.id, 'statut', `${quand(c)} : ${detail(a.s)} → ${detail(b.s)}`);
      }
    }

    // Même prestation et même nature : montants déplacés vers un autre trimestre ou exercice.
    for (const g of new Set([...nouveaux.keys(), ...disparus.keys()])) {
      const nv = (nouveaux.get(g) || []).sort(parPeriode), dp = (disparus.get(g) || []).sort(parPeriode);
      const c = nv[0] || dp[0];
      if (nv.length && dp.length) {
        ajout(c.id, 'decalage', `${esc(c.n)} : ${dp.map(x => `${periode(x)} ${gras(total(x.s))}`).join(', ')}`
          + ` → ${nv.map(x => `${periode(x)} ${gras(total(x.s))}`).join(', ')}`);
      } else {
        nv.forEach(x => ajout(x.id, 'nouveau', `${quand(x)} : ${detail(x.s)}`));
        dp.forEach(x => ajout(x.id, 'disparu', `${quand(x)} : ${detail(x.s)}`));
      }
    }
  }

  // Chaque commentaire rejoint le groupe de sa prestation dans le rapport où il a été saisi.
  for (const c of coms) {
    if (!parMois.has(c.mois)) continue;
    groupe(c.mois, c.prest, { lib: c.lib, ej: c.ej || '', rowId: c.rowId, sansMontant: !!c.sans_montant }).coms.push(c);
  }

  return [...groupes.values()];
}

function journal(projets, mois) {
  const tous = projets.flatMap(p => changements(p, mois));
  const compte = Object.fromEntries(ORDRE_EVT.map(t => [t, 0]));
  tous.forEach(g => { g.evts.forEach(e => { compte[e.type]++; }); compte.commentaire += g.coms.length; });
  const filtres = ORDRE_EVT.filter(t => compte[t]).map(t =>
    `<button type="button" class="badge jf ${EVT[t].cls}${choix.masques.has(t) ? ' off' : ''}" data-t="${t}"
      title="Afficher ou masquer">${EVT[t].lib} ${compte[t]}</button>`).join('');

  const rangEvt = e => ORDRE_EVT.indexOf(e.type);
  const htmlGroupe = g => `<div class="j-prest"${g.rowId ? ` data-id="${g.rowId}"` : ''}>
    <div class="j-tete"><span class="lib">${esc(g.lib)}</span>${g.sansMontant ? ' <span class="lbl">(sans montant)</span>' : ''}
      <span class="lbl">· ${g.ej ? 'EJ ' + esc(g.ej) : 'sans EJ'}</span></div>
    ${g.evts.map(e => `<div class="j-ev"><span class="badge ${EVT[e.type].cls}">${EVT[e.type].lib}</span><span>${e.html}</span></div>`).join('')}
    ${g.coms.map(c => {
      const qui = [c.auteur, c.date].filter(Boolean).join(', ');
      return `<div class="j-com"><span class="badge j-m">Commentaire</span>
        <span><span class="com">« ${esc(c.texte)} »</span>${qui ? ` <span class="lbl">— ${esc(qui)}</span>` : ''}</span></div>`;
    }).join('')}
  </div>`;

  // Vue globale : une ligne repliée par projet, le plus fort mouvement en tête.
  const htmlProjets = (gs, m) => {
    const avant = mois[mois.indexOf(m) - 1];
    return projets.map(p => {
      const siens = gs.filter(g => g.projet === p.nom);
      const ecarts = NATURES.map(n => {
        const a = avant ? prevu(p.rows, n, avant) : 0, b = prevu(p.rows, n, m);
        return { n, a, b, d: avant ? b - a : 0 };
      });
      return { p, siens, ecarts, poids: Math.max(...ecarts.map(e => Math.abs(e.d))) };
    }).filter(x => x.siens.length)
      .sort((x, y) => y.poids - x.poids || x.p.nom.localeCompare(y.p.nom, 'fr'))
      .map(({ p, siens, ecarts }) => {
        const cle = `${m}|${p.nom}`;
        const nEvt = siens.reduce((t, g) => t + g.evts.length, 0), nCom = siens.reduce((t, g) => t + g.coms.length, 0);
        const montants = ecarts.filter(e => Math.abs(e.d) > 1).map(e =>
          `<span class="cel ${e.d > 0 ? 'c-h' : 'c-b'}">${e.n} ${e.d > 0 ? '+' : ''}${court(e.d)}</span>`).join(' ');
        const comptes = [nEvt ? pluriel(nEvt, 'changement') : null, nCom ? pluriel(nCom, 'commentaire') : null]
          .filter(Boolean).join(', ');
        return `<details class="j-projet" data-cle="${esc(cle)}"${deplies.has(cle) ? ' open' : ''}>
          <summary><span class="lib">${esc(p.nom)}</span> ${montants || '<span class="lbl">total inchangé</span>'}
            <span class="lbl">${comptes}</span></summary>${siens.map(htmlGroupe).join('')}</details>`;
      }).join('');
  };

  const sections = [...mois].reverse().map(m => {
    const gs = tous.filter(g => g.mois === m)
      .map(g => ({
        ...g,
        evts: g.evts.filter(e => !choix.masques.has(e.type)).sort((a, b) => rangEvt(a) - rangEvt(b)),
        coms: choix.masques.has('commentaire') ? [] : g.coms,
      }))
      .filter(g => g.evts.length || g.coms.length)
      .sort((a, b) => (a.evts.length ? rangEvt(a.evts[0]) : ORDRE_EVT.length)
        - (b.evts.length ? rangEvt(b.evts[0]) : ORDRE_EVT.length)
        || String(a.lib).localeCompare(String(b.lib), 'fr'));
    if (!gs.length) return '';
    return `<div class="j-mois">Rapport de ${moisLong(m)}</div>${vueGlobale() ? htmlProjets(gs, m) : gs.map(htmlGroupe).join('')}`;
  }).join('');

  const sansColonne = lignes.length && !(COL_COMMENTAIRES in lignes[0]);
  $('journal').innerHTML = `
    <div class="entete-bloc"><h2>Journal des changements</h2><div class="journal-filtres">${filtres}</div></div>
    ${sansColonne ? '<p class="lbl">Commentaires non affichés : la colonne <code>Commentaires</code> est absente ou masquée dans le widget.</p>' : ''}
    ${sections || '<p class="vide">Aucun changement à afficher.</p>'}
    ${mois.length ? `<p class="lbl">Le rapport de ${moisLong(mois[0])} est le point de départ : aucun changement n'y est calculé.</p>` : ''}`;
  $('journal').querySelectorAll('.j-projet').forEach(d => {
    d.ontoggle = () => { if (d.open) deplies.add(d.dataset.cle); else deplies.delete(d.dataset.cle); };
  });
  $('journal').querySelectorAll('.jf').forEach(b => {
    b.onclick = () => {
      const t = b.dataset.t;
      if (choix.masques.has(t)) choix.masques.delete(t); else choix.masques.add(t);
      afficher();
    };
  });
}

function brancherLignes() {
  // Vue globale : une ligne de chronologie ouvre la vue du projet.
  document.querySelectorAll('tr[data-projet]').forEach(el => {
    el.onclick = () => { choix.projet = el.dataset.projet; afficher(); window.scrollTo(0, 0); };
  });
  document.querySelectorAll('tr[data-id], .j-prest[data-id]').forEach(el => {
    if (!el.title) el.title = 'Sélectionner la ligne dans Grist';
    el.onclick = () => grist.setCursorPos({ rowId: Number(el.dataset.id) });
  });
}