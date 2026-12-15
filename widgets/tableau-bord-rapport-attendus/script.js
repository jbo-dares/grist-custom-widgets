// Attendus du dernier rapport budgétaire, positionnés par rapport à la date du jour.
// Table : Op_rapport_montants, accès « lecture de la table ».
// Dépend de common/grist-commun.js (objet Commun).
const { fmt, court, esc, moisLong, dateFr: date, NON_RATTACHE } = Commun;
const $ = id => document.getElementById(id);

const REQUIS = ['Nature', 'Exercice', 'Trimestre', 'Statut', 'Montant', 'Mois_rapport',
                'Projet_intitule', 'Chef_de_projet', 'Libelle', 'Num_ej', 'Prestataire', 'Marche', 'Cle_prestation'];
const TYPES = {
  DA: { lib: 'DA', long: 'DA / engagement', source: 'AE programmées ou validées' },
  SF: { lib: 'SF', long: 'Service fait', source: 'CP programmés' },
  FA: { lib: 'Facture', long: 'Facture / paiement', source: 'CP validés' },
};
const ORDRE_TYPES = ['DA', 'SF', 'FA'];
const nomProjet = r => r.Projet_intitule || NON_RATTACHE;

// Statut du rapport → attendu. Le consommé n'attend plus rien.
function typeAttendu(r) {
  if (r.Nature === 'AE' && (r.Statut === 'programmé' || r.Statut === 'validé')) return 'DA';
  if (r.Nature === 'CP' && r.Statut === 'programmé') return 'SF';
  if (r.Nature === 'CP' && r.Statut === 'validé') return 'FA';
  return null;
}

// Fin du trimestre ; les DA de T4 sont attendues au 30 novembre.
function echeance(type, ex, tr) {
  return type === 'DA' && tr === 4 ? new Date(ex, 10, 30) : new Date(ex, tr * 3, 0);
}

let lignes = [];
const choix = { projet: '*', types: new Set(ORDRE_TYPES), finGestion: false };
let aCopier = [];

grist.ready({ requiredAccess: 'read table' });
// Grist ne transmet que les colonnes visibles dans la section du widget.
grist.onRecords(rows => { lignes = rows; afficher(); });

function afficher() {
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const annee = auj.getFullYear();
  const q0 = annee * 4 + Math.floor(auj.getMonth() / 3);  // trimestre en cours, en index absolu
  const nomT = i => `T${(i % 4) + 1} ${Math.floor(i / 4)}`;
  const PERIODES = ['En retard', `Trimestre en cours (${nomT(q0)})`, `T+1 (${nomT(q0 + 1)})`,
                    `T+2 (${nomT(q0 + 2)})`, `Au-delà (à partir de ${nomT(q0 + 3)})`];

  const msg = Commun.alerteColonnes(lignes, REQUIS);
  const avert = msg ? [msg] : [];
  if (!lignes.length) { $('periodes').innerHTML = '<p>Aucun montant à afficher.</p>'; return; }

  // Dernier rapport uniquement.
  const mois = lignes.map(r => r.Mois_rapport).filter(Boolean).sort().pop();
  const duMois = lignes.filter(r => r.Mois_rapport === mois);

  // Un attendu = une prestation × un type × un trimestre.
  const parCle = new Map();
  let sansTrimestre = 0;
  for (const r of duMois) {
    const type = typeAttendu(r);
    if (!type) continue;
    if (!r.Exercice || !(r.Trimestre >= 1 && r.Trimestre <= 4)) { sansTrimestre++; continue; }
    const k = `${r.Cle_prestation}|${type}|${r.Exercice}|${r.Trimestre}`;
    if (!parCle.has(k)) {
      parCle.set(k, { type, ex: r.Exercice, tr: r.Trimestre, projet: nomProjet(r), chef: r.Chef_de_projet,
                      lib: r.Libelle, ej: r.Num_ej, presta: r.Prestataire, marche: r.Marche, id: r.id, montant: 0 });
    }
    parCle.get(k).montant += r.Montant || 0;
  }
  if (sansTrimestre) avert.push(`${sansTrimestre} montant(s) non consommé(s) sans exercice ou trimestre, non affiché(s).`);
  $('alerte').innerHTML = avert.map(a => `<div class="avert">${a}</div>`).join('');

  const tous = [...parCle.values()].filter(a => Math.abs(a.montant) >= 0.5).map(a => {
    a.echeance = echeance(a.type, a.ex, a.tr);
    const d = (a.ex * 4 + a.tr - 1) - q0;
    a.periode = a.echeance < auj ? 0 : d <= 0 ? 1 : d === 1 ? 2 : d === 2 ? 3 : 4;
    a.jours = a.periode === 0 ? Math.round((auj - a.echeance) / 864e5) : 0;
    return a;
  });

  const projetsDispo = [...new Set(tous.map(a => a.projet))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (choix.projet !== '*' && !projetsDispo.includes(choix.projet)) choix.projet = '*';
  const sel = tous.filter(a =>
    (choix.projet === '*' || a.projet === choix.projet)
    && choix.types.has(a.type)
    && (!choix.finGestion || (a.ex === annee && a.periode <= 1)));

  entete(auj, mois);
  selection(projetsDispo, mois);
  bilan(sel);
  periodes(sel, PERIODES, auj, mois);
}

function entete(auj, mois) {
  Commun.entete(`Attendus du rapport budgétaire — situation au ${date(auj)}`, [
    `Rapport de ${moisLong(mois)}`,
    `Projet : ${choix.projet === '*' ? 'tous' : choix.projet}`,
    choix.finGestion ? `Fin de gestion ${auj.getFullYear()}` : null,
  ]);
}

function selection(projetsDispo, mois) {
  const opt = (v, cur, lib = v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(lib)}</option>`;
  $('selection').innerHTML = `
    <label>Projet <select id="f-projet">${opt('*', choix.projet, 'Tous')}${projetsDispo.map(p => opt(p, choix.projet)).join('')}</select></label>
    <span class="groupe-filtre">${ORDRE_TYPES.map(t => `<label><input type="checkbox" data-type="${t}"${choix.types.has(t) ? ' checked' : ''}>
      <span class="ty ${t}">${TYPES[t].lib}</span></label>`).join('')}</span>
    <label title="Uniquement ce qui doit aboutir avant le 31 décembre : retards et trimestre en cours de l'exercice">
      <input type="checkbox" id="f-fin"${choix.finGestion ? ' checked' : ''}> Fin de gestion</label>
    <span class="info">Données du rapport de ${moisLong(mois)} : ce qui a été consommé depuis n'y figure pas</span>`;
  $('f-projet').onchange = e => { choix.projet = e.target.value; afficher(); };
  $('f-fin').onchange = e => { choix.finGestion = e.target.checked; afficher(); };
  $('selection').querySelectorAll('input[data-type]').forEach(cb => {
    cb.onchange = () => { cb.checked ? choix.types.add(cb.dataset.type) : choix.types.delete(cb.dataset.type); afficher(); };
  });
}

function bilan(sel) {
  $('bilan').innerHTML = ORDRE_TYPES.map(t => {
    const l = sel.filter(a => a.type === t), r = l.filter(a => a.periode === 0);
    const somme = x => x.reduce((s, a) => s + a.montant, 0);
    return `<div class="kpi ${t}">
      <div><span class="ty ${t}">${TYPES[t].lib}</span> <span class="lbl">${TYPES[t].source}</span></div>
      <div class="tot">${l.length} · ${court(somme(l))}</div>
      <div class="retard-txt">${r.length ? `dont ${r.length} en retard · ${court(somme(r))}` : '&nbsp;'}</div></div>`;
  }).join('');
}

function periodes(sel, PERIODES, auj, mois) {
  aCopier = [];
  const ordre = (a, b) => a.echeance - b.echeance
    || ORDRE_TYPES.indexOf(a.type) - ORDRE_TYPES.indexOf(b.type) || String(a.lib).localeCompare(String(b.lib), 'fr');

  $('periodes').innerHTML = PERIODES.map((titre, p) => {
    const l = sel.filter(a => a.periode === p);
    if (choix.finGestion && p > 1) return '';
    const somme = x => x.reduce((s, a) => s + a.montant, 0);
    const parProjet = new Map();
    l.forEach(a => { if (!parProjet.has(a.projet)) parProjet.set(a.projet, []); parProjet.get(a.projet).push(a); });
    const projets = [...parProjet].sort(([na, a], [nb, b]) =>
      (na === NON_RATTACHE) - (nb === NON_RATTACHE) || somme(b) - somme(a));

    return `<section class="periode${p === 0 ? ' retard' : ''}">
      <h2>${titre} <span class="lbl">${l.length} attendu${l.length > 1 ? 's' : ''} · ${court(somme(l))}</span></h2>
      ${l.length ? projets.map(([nom, as]) => {
        as.sort(ordre);
        const chef = as.find(a => a.chef)?.chef;
        const i = aCopier.push(texteProjet(nom, chef, titre, as, auj, mois)) - 1;
        return `<div class="projet-l">
          <div class="pj-tete">
            <div><b>${esc(nom)}</b>${chef ? ` <span class="lbl">· Chef de projet AMOA : ${esc(chef)}</span>` : ''}</div>
            <div class="pj-droite">${as.length} · ${court(somme(as))}
              <button type="button" class="copier" data-c="${i}" title="Copier la liste pour un courriel">Copier</button></div>
          </div>
          <table class="t cliquable">
            <colgroup><col style="width:9%"><col style="width:45%"><col style="width:16%"><col style="width:16%"><col style="width:14%"></colgroup>
            <tbody>${as.map(ligne).join('')}</tbody></table></div>`;
      }).join('') : '<p class="vide">Aucun attendu.</p>'}
    </section>`;
  }).join('');

  $('periodes').querySelectorAll('tr[data-id]').forEach(tr => {
    tr.title = 'Sélectionner la ligne dans Grist';
    tr.onclick = () => grist.setCursorPos({ rowId: Number(tr.dataset.id) });
  });
  $('periodes').querySelectorAll('.copier').forEach(b => {
    b.onclick = () => copier(aCopier[Number(b.dataset.c)], b);
  });
}

function ligne(a) {
  const qui = [a.marche && `Marché ${a.marche}`, a.presta].filter(Boolean).join(' · ');
  return `<tr data-id="${a.id}">
    <td><span class="ty ${a.type}">${TYPES[a.type].lib}</span></td>
    <td><div class="lib">${esc(a.lib)}</div>${qui ? `<div class="lbl">${esc(qui)}</div>` : ''}</td>
    <td class="lbl">${a.ej ? 'EJ ' + esc(a.ej) : 'sans EJ'}</td>
    <td>${date(a.echeance)}${a.jours ? `<div class="retard-j">depuis ${a.jours} j</div>` : ''}</td>
    <td class="num">${fmt.format(a.montant)}</td></tr>`;
}

// Texte brut prêt à coller dans un courriel au chef de projet.
// Les espaces insécables (formats français des montants, saisies dans Grist) deviennent des espaces simples.
function texteProjet(nom, chef, periode, as, auj, mois) {
  const propre = s => String(s ?? '').replace(/[\u00A0\u202F\u2007]/g, ' ').replace(/ {2,}/g, ' ').trim();
  const tete = `${propre(nom)} — ${periode.toLowerCase()} (rapport de ${moisLong(mois)}, situation au ${date(auj)})`;
  const lignes = as.map(a => `- ${TYPES[a.type].long} : ${propre(a.lib)}`
    + `${a.ej ? ` (EJ ${propre(a.ej)})` : ' (sans EJ)'}${a.presta ? `, ${propre(a.presta)}` : ''}`
    + ` — échéance ${date(a.echeance)}${a.jours ? `, en retard de ${a.jours} jours` : ''} — ${fmt.format(a.montant)}`);
  return [tete, ...lignes].map(propre).join('\n');
}

async function copier(texte, bouton) {
  try {
    await navigator.clipboard.writeText(texte);
  } catch {
    // Repli si l'iframe n'a pas accès au presse-papiers.
    const ta = document.createElement('textarea');
    ta.value = texte;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  const lib = bouton.textContent;
  bouton.textContent = 'Copié';
  setTimeout(() => { bouton.textContent = lib; }, 1500);
}