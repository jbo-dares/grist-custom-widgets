// Évolution d'un projet, rapport après rapport. Table : Op_rapport_montants, accès « lecture de la table ».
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
const libEx = () => (choix.exercice === '*' ? 'tous exercices' : `exercice ${choix.exercice}`);
// Montant en gras, pour le distinguer des libellés dans le journal.
const gras = v => `<b>${court(v)}</b>`;
const detail = s => STATUTS.filter(st => Math.abs(s[st] || 0) >= 0.5)
  .map(st => `${st} ${gras(s[st])}`).join(', ') || gras(0);

let lignes = [];
// Les changements de statut (programmé → validé…) sont fréquents : masqués par défaut.
const choix = { projet: null, exercice: '*', masques: new Set(['statut']) };

grist.ready({ requiredAccess: 'read table' });
grist.onRecords(rows => { lignes = rows; afficher(); });

function afficher() {
  const msg = Commun.alerteColonnes(lignes, REQUIS);
  $('alerte').innerHTML = msg ? `<div class="avert">${msg}</div>` : '';
  if (!lignes.length) { $('journal').innerHTML = '<p>Aucun montant à afficher.</p>'; return; }

  const projetsDispo = [...new Set(lignes.map(nomProjet))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (!projetsDispo.includes(choix.projet)) choix.projet = projetsDispo[0];
  const duProjet = lignes.filter(r => nomProjet(r) === choix.projet);

  const exDispo = [...new Set(duProjet.map(r => r.Exercice).filter(Boolean))].sort();
  if (choix.exercice !== '*' && !exDispo.includes(choix.exercice)) choix.exercice = '*';
  const sel = choix.exercice === '*' ? duProjet : duProjet.filter(r => r.Exercice === choix.exercice);

  // Tous les rapports reçus, même ceux où le projet n'apparaît plus : c'est ce qui révèle une disparition.
  const mois = [...new Set(lignes.map(r => r.Mois_rapport).filter(Boolean))].sort();
  const ident = identites(sel);

  // Commentaires, rattachés à leur prestation et à leur rapport.
  const coms = lireTousCommentaires(sel, ident);
  const comsParCellule = new Map();
  for (const c of coms) {
    const k = `${c.prest}|${c.mois}`;
    (comsParCellule.get(k) || comsParCellule.set(k, []).get(k)).push(c);
  }

  entete(duProjet, mois);
  selection(projetsDispo, exDispo);
  courbes(sel, mois);
  $('chrono-ae').innerHTML = chronologie(sel, mois, ident, 'AE', comsParCellule);
  $('chrono-cp').innerHTML = chronologie(sel, mois, ident, 'CP', comsParCellule);
  journal(sel, mois, ident, coms);
  brancherLignes();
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

function entete(duProjet, mois) {
  const chef = duProjet.find(r => r.Chef_de_projet)?.Chef_de_projet;
  Commun.entete(`Évolution du projet ${choix.projet} — ${libEx()}`, [
    mois.length ? `Rapports de ${moisLong(mois[0])} à ${moisLong(mois[mois.length - 1])} (${mois.length})` : null,
    chef ? `Chef de projet AMOA : ${chef}` : null,
  ]);
}

function selection(projetsDispo, exDispo) {
  const opt = (v, cur, lib = v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(lib)}</option>`;
  // Lié à une vue Ref_projets, le widget ne reçoit qu'un projet : pas de sélecteur.
  $('selection').innerHTML = `
    ${projetsDispo.length > 1
      ? `<label>Projet <select id="f-projet">${projetsDispo.map(p => opt(p, choix.projet)).join('')}</select></label>` : ''}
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

function courbes(sel, mois) {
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
      <div class="lbl">Prévu ${court(series.prevu[der])} (${delta >= 0 ? '+' : ''}${court(delta)} depuis ${moisLong(mois[0])})
        · consommé ${court(series.cons[der])}</div></div>`;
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

function chronologie(rows, mois, ident, n, comsParCellule) {
  const p = new Map();
  for (const r of rows) {
    if (r.Nature !== n || !r.Mois_rapport) continue;
    const id = ident(r);
    if (!p.has(id)) p.set(id, { cle: id, vu: '', premier: r.Mois_rapport, periode: Infinity, mois: new Map() });
    const x = p.get(id);
    // Ordre chronologique : premier rapport où la prestation figure, puis première échéance.
    if (r.Mois_rapport < x.premier) x.premier = r.Mois_rapport;
    if (r.Exercice && r.Trimestre) x.periode = Math.min(x.periode, r.Exercice * 10 + r.Trimestre);
    // Libellé, EJ et prestataire du rapport le plus récent où la prestation figure.
    if (r.Mois_rapport >= x.vu) {
      Object.assign(x, { vu: r.Mois_rapport, lib: r.Libelle, ej: r.Num_ej, presta: r.Prestataire, id: r.id });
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
      const note = cs ? cs.map(k => `\nCommentaire : « ${k.texte} »${k.auteur ? ` (${k.auteur})` : ''}`).join('') : '';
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

  const liste = [...p.values()]
    .filter(x => [...x.mois.keys()].some(m => m >= depuis))
    .sort((a, b) => a.premier.localeCompare(b.premier) || a.periode - b.periode
      || String(a.lib).localeCompare(String(b.lib), 'fr'));

  // Total du projet pour cette nature, mois par mois (égal à la courbe « prévu » aux mois de rapport).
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
    ${calendrier.length > MAX_MOIS ? `<span class="lbl">${MAX_MOIS} derniers mois</span>` : ''}</div>`;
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
    <span class="item"><span class="com-ex"></span>commentaire (survoler la cellule)</span></div>`;

  return `${titre}
    <table class="t chrono cliquable">
      <colgroup><col style="width:26%">${affiches.map(() => '<col>').join('')}</colgroup>
      <thead><tr><th class="l">Prestation</th>${entetes}</tr></thead>
      <tbody>${liste.map(x => {
        // Libellé et EJ sur une ligne chacun ; le survol affiche le libellé complet, l'EJ et le prestataire.
        const infos = [x.lib, x.ej ? `EJ ${x.ej}` : 'sans EJ', x.presta].filter(Boolean).join('\n');
        return `<tr data-id="${x.id}"><td class="l" title="${esc(infos)}">
            <div class="lib-1">${esc(x.lib)}</div><div class="lbl">${x.ej ? 'EJ ' + esc(x.ej) : 'sans EJ'}</div></td>
          ${cellules.map(f => f(x)).join('')}</tr>`;
      }).join('')}</tbody>
      <tfoot><tr><td class="l"><div class="lib-1">Total ${n}</div></td>${pied}</tr></tfoot>
    </table>
    ${legende}`;
}

// --- Journal -------------------------------------------------------------------------

function journal(rows, mois, ident, coms) {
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
    if (!groupes.has(k)) groupes.set(k, { mois: m, id, ...info, evts: [], coms: [] });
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

  const tous = [...groupes.values()];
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
    return gs.length ? `<div class="j-mois">Rapport de ${moisLong(m)}</div>${gs.map(htmlGroupe).join('')}` : '';
  }).join('');

  const sansColonne = rows.length && !(COL_COMMENTAIRES in rows[0]);
  $('journal').innerHTML = `
    <div class="entete-bloc"><h2>Journal des changements</h2><div class="journal-filtres">${filtres}</div></div>
    ${sansColonne ? '<p class="lbl">Commentaires non affichés : la colonne <code>Commentaires</code> est absente ou masquée dans le widget.</p>' : ''}
    ${sections || '<p class="vide">Aucun changement à afficher.</p>'}
    ${mois.length ? `<p class="lbl">Le rapport de ${moisLong(mois[0])} est le point de départ : aucun changement n'y est calculé.</p>` : ''}`;
  $('journal').querySelectorAll('.jf').forEach(b => {
    b.onclick = () => {
      const t = b.dataset.t;
      if (choix.masques.has(t)) choix.masques.delete(t); else choix.masques.add(t);
      afficher();
    };
  });
}

function brancherLignes() {
  document.querySelectorAll('tr[data-id], .j-prest[data-id]').forEach(el => {
    if (!el.title) el.title = 'Sélectionner la ligne dans Grist';
    el.onclick = () => grist.setCursorPos({ rowId: Number(el.dataset.id) });
  });
}