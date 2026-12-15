# Grist Custom Widgets

Ce dépôt contient une collection centralisée de **widgets personnalisés pour Grist**, permettant de créer des interfaces riches et réutilisables à travers plusieurs pages ou documents Grist.

## Objectif

Centraliser tous les widgets personnalisés utilisés dans différents projets Grist pour faciliter leur maintenance, leur partage et leur réutilisation. Ils sont servis directement par **GitHub Pages**.

Les widgets reposent sur des standards web (HTML, CSS, JavaScript) et sur le [DSFR](https://www.systeme-de-design.gouv.fr/) (Système de design de l'État).

## Structure du dépôt

```
grist-custom-widgets/
├── README.md
├── scripts/
│   └── generate-readme-table.mjs   # régénère le tableau des widgets à partir de widgets/*/widget.json
├── .github/workflows/
│   └── update-readme.yml           # action qui exécute le script à chaque push sur widgets/**
└── widgets/
    ├── common/
    │   ├── theme.css                # tokens de design (couleurs, police) partagés entre widgets
    │   ├── rapport.css              # styles communs aux tableaux de bord du rapport budgétaire
    │   └── grist-commun.js          # utilitaires communs : thème clair, formats, en-tête, contrôle des colonnes
    ├── page-couverture/
    │   ├── index.html
    │   └── widget.json
    ├── tableau-bord-programmation/ (plus utilisé)
    │   ├── index.html
    │   └── widget.json
    ├── tableau-bord-rapport-attendus/
    │   ├── index.html
    │   ├── style.css
    │   ├── script.js
    │   └── widget.json
    └── tableau-bord-rapport-restitution/
        ├── index.html
        ├── style.css
        ├── script.js
        └── widget.json
```

### Convention de nommage des widgets

Chaque dossier porte un nom explicite en kebab-case décrivant l'usage du widget :

- `page-couverture` : page de garde, bandeau d'en-tête DSFR ;
- `tableau-bord-programmation` : suivi de la programmation budgétaire (suivi interne) ;
- `tableau-bord-rapport-restitution` : restitution du rapport budgétaire mensuel ;
- `tableau-bord-rapport-attendus` : attendus du dernier rapport budgétaire.

### Organisation d'un widget

Deux formes coexistent :

- **un seul fichier** `index.html` (HTML, CSS et JavaScript) : `page-couverture`, `tableau-bord-programmation` ;
- **trois fichiers** `index.html`, `style.css` et `script.js`, qui s'appuient sur `common/` : les tableaux de bord du rapport. Le code commun (thème clair, formats, en-tête, impression) n'y est écrit qu'une fois.

Le contenu de `common/` s'applique à tous les widgets qui le chargent dès le push. Après une modification, incrémenter le paramètre de version dans les liens (`grist-commun.js?v=2`, `rapport.css?v=2`) : chaque widget reçoit ainsi la nouvelle version au lieu de celle en cache.

Pour itérer dans l'éditeur de widget de Grist, copier le contenu de `script.js` dans l'onglet JavaScript, et celui de `index.html` dans l'onglet HTML, en remplaçant les chemins relatifs (`../common/…`) par les adresses complètes :

```
https://jbo-dares.github.io/grist-custom-widgets/widgets/common/grist-commun.js
```

## Utiliser un widget dans Grist

Le dépôt est publié sur GitHub Pages. Chaque widget est accessible à l'adresse suivante, qui **se met à jour automatiquement** à chaque push sur `main` (déploiement en général en moins de 2 minutes) :

```
https://jbo-dares.github.io/grist-custom-widgets/widgets/<nom-du-widget>/index.html
```

1. Copier l'adresse du widget dans le tableau ci-dessous.
2. Dans le document Grist, ajouter un widget de type **Personnalisé** sur la table indiquée en premier dans la colonne « Tables ».
3. Dans les options du widget, saisir l'adresse, puis accorder le niveau d'accès demandé.
4. Si le widget attend des colonnes formules, les créer (voir la section du widget). Un bandeau signale les colonnes manquantes.

GitHub Pages peut garder l'ancienne version en cache quelques minutes. Si Grist n'affiche pas la dernière version après un push, recharger la page (Ctrl+Maj+R) ou patienter 1 à 2 minutes.

## Widgets disponibles

<!-- WIDGETS_TABLE:START -->
| Nom du widget | Description | Tables | URL directe |
|---------------|-------------|--------|-------------|
| `page-couverture` | Page de garde DSFR : bloc marque, titre/sous-titre, chapeau, contenu markdown (avec placeholders {cle} pour données agrégées). | – | [`https://jbo-dares.github.io/grist-custom-widgets/widgets/page-couverture/index.html`](https://jbo-dares.github.io/grist-custom-widgets/widgets/page-couverture/index.html) |
| `tableau-bord-programmation` | Tableau de bord de programmation budgétaire : KPI globaux, blocs projets, histogrammes de saisonnalité, modales d'aperçu. | `Op_programmation`, `Ref_textes_information` | [`https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-programmation/index.html`](https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-programmation/index.html) |
| `tableau-bord-rapport-attendus` | Attendus du dernier rapport budgétaire (DA, services faits, factures) classés par rapport à la date du jour, par période puis par projet, avec filtre fin de gestion et copie pour les chefs de projet. | `Op_rapport_montants` | [`https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-rapport-attendus/index.html`](https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-rapport-attendus/index.html) |
| `tableau-bord-rapport-restitution` | Restitution du rapport budgétaire mensuel : AE et CP par statut, saisonnalité, synthèse par enveloppe, détail par projet et prestation, écarts avec le rapport précédent. | `Op_rapport_montants` | [`https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-rapport-restitution/index.html`](https://jbo-dares.github.io/grist-custom-widgets/widgets/tableau-bord-rapport-restitution/index.html) |
<!-- WIDGETS_TABLE:END -->

Ce tableau est régénéré automatiquement par une GitHub Action (voir plus bas). Ne pas le modifier à la main : modifier `widgets/<nom>/widget.json`.

## Automatisation du README (GitHub Action)

Le tableau ci-dessus est maintenu à jour par le workflow `.github/workflows/update-readme.yml` :

1. À chaque push sur `main` qui touche `widgets/**`, la GitHub Action s'exécute.
2. Elle lance `node scripts/generate-readme-table.mjs`, qui parcourt les dossiers `widgets/<nom>/` contenant un `index.html`, lit leur `widget.json` et reconstruit le tableau entre les marqueurs `<!-- WIDGETS_TABLE:START -->` et `<!-- WIDGETS_TABLE:END -->`.
3. Si le README a changé, l'action le commite et le pousse (via `stefanzweifel/git-auto-commit-action`).

Pour ajouter un widget, il suffit de créer son dossier avec un `index.html` **et** un `widget.json` :

```json
{
  "title": "mon-nouveau-widget",
  "description": "Ce que fait le widget en une phrase.",
  "tables": ["Table_source", "Autre_table_lue"]
}
```

`tables` est facultatif : la table à laquelle on rattache le widget en premier, puis les autres tables qu'il lit.

Le workflow peut aussi être lancé à la main depuis l'onglet **Actions** du dépôt (`workflow_dispatch`).

## Tableaux de bord du rapport budgétaire

`tableau-bord-rapport-restitution` et `tableau-bord-rapport-attendus` lisent les données importées depuis le rapport budgétaire mensuel (dépôt « Suivi budgétaire »).

| Widget | Usage |
| --- | --- |
| Restitution | Ce que dit un rapport : AE et CP par statut, saisonnalité, synthèse par enveloppe (projet × exercice), détail par projet et prestation, écarts avec le rapport précédent. Le rapport et l'exercice se choisissent dans le widget |
| Attendus | Ce qui doit se passer et quand : DA, services faits et factures du dernier rapport, classés par rapport à la date du jour (en retard, trimestre en cours, T+1, T+2, au-delà), puis par projet. Filtre fin de gestion, bouton « Copier » par projet pour un courriel au chef de projet |

### Installation

1. Ajouter un widget **Personnalisé** sur la table `Op_rapport_montants`.
2. Saisir l'adresse du widget, puis accorder l'accès **Lecture de la table**. Le widget ne voit que cette table.
3. Créer les colonnes formules listées ci-dessous si elles n'existent pas.
4. Rendre visibles dans le widget (panneau de droite) toutes les colonnes listées ci-dessous. Grist ne transmet au widget que les colonnes visibles : une colonne ajoutée après la création du widget y est masquée par défaut. Le widget affiche un bandeau qui nomme les colonnes manquantes.

Option pour la restitution : lier le widget à une vue de `Ref_rapports` (*Sélectionner par* → `Rapport`) pour afficher le rapport choisi dans cette vue.

### Données utilisées

Les deux widgets lisent uniquement `Op_rapport_montants`. Les informations des autres tables y sont recopiées par des colonnes formules.

| Table | Rôle |
| --- | --- |
| `Op_rapport_montants` | Table lue par les widgets : un montant non nul par prestation, nature, exercice, trimestre et statut |
| `Op_rapport_prestations` | Libellé, EJ, prestataire et marché de chaque prestation |
| `Ref_rapports` | Mois du rapport et rapport précédent |
| `Lien_rubriques_projets` | Rattachement des rubriques aux projets |
| `Ref_projets` | Intitulé du projet et chef de projet AMOA |

Colonnes de `Op_rapport_montants` utilisées :

| Colonne | Type | Origine ou formule |
| --- | --- | --- |
| `Nature`, `Exercice`, `Trimestre`, `Statut`, `Montant` | | Écrites par l'import |
| `Montant_precedent`, `Ecart` | Numeric | Formules de comparaison au rapport précédent |
| `Mois_rapport` | Text | `$Rapport.Mois_concerne` |
| `Mois_precedent` | Text | `$Rapport.Rapport_precedent.Mois_concerne if $Rapport.Rapport_precedent else None` |
| `Libelle` | Text | `$Prestation.Objet or $Prestation.Prestataire or $Prestation.Rubrique` |
| `Num_ej` | Text | `$Prestation.Num_ej` |
| `Prestataire` | Text | `$Prestation.Prestataire` |
| `Marche` | Text | `$Prestation.Ref` |
| `Cle_prestation` | Text | `$Prestation.Cle` |
| `Chef_de_projet` | Text | `", ".join(c.Intitule for c in $Projet.Chef_De_Projet_AMOA) if $Projet else ""` |
| `Projet_intitule` | Text | Voir ci-dessous |

`Projet_intitule` :

```python
if $Projet:
  return $Projet.Intitule
lien = Lien_rubriques_projets.lookupOne(Rubrique_norm=$Prestation.Rubrique_norm)
if lien.Hors_projet:
  return "Hors projet – " + lien.Hors_projet
return "Rubrique non rattachée"
```

Le texte « Rubrique non rattachée » doit rester identique à la constante `NON_RATTACHE` de `common/grist-commun.js` : les widgets s'en servent pour placer ces rubriques en fin de liste et les signaler.

### Règles de calcul

- **Étape d'une prestation** (restitution) : l'étape la moins avancée qui reste, dans l'ordre programmé, validé, consommé.
- **Attendus** :

  | Montant non consommé | Attendu |
  | --- | --- |
  | AE programmé ou validé | DA / engagement |
  | CP programmé | Service fait |
  | CP validé | Facture / paiement |

- **Échéance** : fin du trimestre prévu, sauf pour les DA prévues en T4, attendues au 30 novembre.
- **Retard** : échéance dépassée à la date du jour. Les attendus viennent du dernier rapport : un montant consommé depuis ce rapport peut donc encore apparaître.
- **Fin de gestion** : uniquement l'exercice de l'année en cours, en retard ou attendu dans le trimestre en cours.

## Placeholders `{cle}` et données agrégées (widget page-couverture)

Le widget `page-couverture` permet d'insérer des valeurs dynamiques dans le texte markdown (`masque`) avec la syntaxe `{cle}`.

1. Dans Grist, créer une **colonne formule** (ou s'appuyer sur une table de résumé) qui calcule les agrégats et produit un texte JSON, par exemple :
   ```python
   import json
   json.dumps({
     "nb_projets": PROJETS.lookupRecords().__len__(),
     "budget_total": "450 000 €"
   })
   ```
2. Associer cette colonne au champ facultatif **« Données agrégées (JSON) »** du widget.
3. Dans le texte `masque`, utiliser les clés directement :
   ```
   Ce document couvre **{nb_projets}** projets pour un budget total de **{budget_total}**.
   ```

Les clés non reconnues sont laissées telles quelles dans le texte, ce qui permet de repérer une faute de frappe.

## Homogénéisation visuelle entre les widgets

Tous les widgets partagent :

- la même version du DSFR (**1.13.1**) ;
- les mêmes tokens de couleur et de police, dans `widgets/common/theme.css` (Bleu France `#000091`, vert, orange et rouge DSFR, police Marianne) :
  ```html
  <link rel="stylesheet" href="https://jbo-dares.github.io/grist-custom-widgets/widgets/common/theme.css">
  ```

Les tableaux de bord du rapport partagent en plus `common/rapport.css` (en-tête, filtres, cartes, tableaux, impression) et `common/grist-commun.js`.

Restent hétérogènes : `tableau-bord-programmation` et les tableaux de bord du rapport utilisent des composants propres (`.kpi-card`, `.project-block`, `.kpi`, `.projet`…) plutôt que les composants DSFR natifs (`fr-badge`, `fr-card`, `fr-table`…) utilisés par `page-couverture`. Une homogénéité complète passerait par une migration vers ces composants, widget par widget.

## Développement et maintenance

Pour ajouter un widget :

1. Créer un dossier `widgets/nom-du-widget/`.
2. Y placer un `index.html` (seul, ou accompagné de `style.css` et `script.js`) et un `widget.json` (titre, description, tables).
3. Pousser sur `main` : GitHub Pages redéploie, et la GitHub Action met à jour le tableau des widgets.

## Dépendances externes

- [Grist Plugin API](https://docs.getgrist.com/grist-plugin-api/)
- [DSFR v1.13.1](https://cdn.jsdelivr.net/npm/@gouvfr/dsfr@1.13.1/dist/dsfr/)
- [Marked.js](https://cdn.jsdelivr.net/npm/marked/marked.min.js) (page-couverture)

## Licence

Ce projet est sous licence MIT : voir le fichier [LICENSE](./LICENSE).

## Contributeurs

- Jean-Baptiste Olivier ([@jbo-dares](https://github.com/jbo-dares))

---

Merci Pliage!