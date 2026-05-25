# Configurateur « Composez votre assistant IA » — Setup NocoDB

La page `/custom-ai` fonctionne exactement comme `/order` : le catalogue de
fonctionnalités est lu **en direct depuis NocoDB**, et chaque sélection validée
par un client crée un enregistrement dans NocoDB + envoie une notification Telegram.

Il faut créer **2 tables** dans la même base NocoDB que les commandes, puis
renseigner leurs IDs dans les variables d'environnement.

---

## 1. Table « Features » (catalogue, lecture)

C'est la table que tu pourras éditer pour **ajouter / supprimer / modifier** des
fonctionnalités. Toute modification est reflétée sur la page sans redéploiement.

### Création la plus simple — import du CSV

1. Dans NocoDB, **Create Table → Import → Upload CSV**.
2. Choisis le fichier `data/custom-ai-features.csv` (à la racine du repo).
   Il contient déjà les 25 fonctionnalités, bilingue FR/EN.
3. NocoDB crée automatiquement les colonnes à partir de l'en-tête.

### Colonnes attendues (noms exacts)

| Colonne | Type NocoDB | Description |
|---|---|---|
| `Feature_ID` | Single line text | Identifiant stable et unique (`socle`, `vision`, ...). **Ne pas changer** une fois utilisé. |
| `Nom_FR` | Single line text | Nom affiché en français |
| `Nom_EN` | Single line text | Nom affiché en anglais |
| `Description_FR` | Long text | Description française |
| `Description_EN` | Long text | Description anglaise |
| `Categorie_FR` | Single line text | Catégorie (regroupe les modules) en français |
| `Categorie_EN` | Single line text | Catégorie en anglais |
| `Phase` | Single line text | `Base`, `Phase 1`, `Phase 2`, `Phase 3`, `Phase 4`, `Option` |
| `Prix_Dev` | Number | Coût de développement en € (one-shot) |
| `Cout_Fixe_Mensuel` | Number | Coût fixe mensuel en € (socle) |
| `Cout_Par_Demande` | Decimal | Coût variable par demande en € (ex: `0.05`) |
| `Impact` | Number | Note d'impact de 1 à 5 (étoiles) |
| `IA` | Checkbox | Affiche le badge « IA » |
| `Requis` | Checkbox | Module obligatoire (toujours coché, non décochable) |
| `Actif` | Checkbox | Si décoché, la fonctionnalité n'apparaît pas sur la page |
| `Ordre` | Number | Ordre d'affichage (croissant) |

> **Important après import CSV** : vérifie que `Prix_Dev`, `Cout_Fixe_Mensuel`,
> `Cout_Par_Demande`, `Impact`, `Ordre` sont bien en type **Number/Decimal**, et
> que `IA`, `Requis`, `Actif` sont bien en type **Checkbox**. Le code reste
> tolérant (il sait lire `true`/`false` en texte), mais le type Checkbox rend
> l'édition plus agréable dans NocoDB.

### Pour ajouter une fonctionnalité plus tard

Ajoute simplement une ligne dans la table : remplis au minimum `Feature_ID`
(unique), `Nom_FR`/`Nom_EN`, `Categorie_FR`/`Categorie_EN`, `Phase`, les prix,
`Impact`, et coche `Actif`. Elle apparaît automatiquement sur la page.
Pour en retirer une sans la supprimer, décoche simplement `Actif`.

---

## 2. Table « AI_Submissions » (sélections clients, écriture)

Cette table reçoit les sélections validées. Crée-la **vide** avec ces colonnes :

| Colonne | Type NocoDB | Description |
|---|---|---|
| `Reference` | Single line text | Référence projet (ex: `CPM-20260525-A1B2`) |
| `Nom` | Single line text | Nom & prénom du client |
| `Entreprise` | Single line text | Société (optionnel) |
| `Email` | Email (ou texte) | Email du client |
| `Telephone` | Phone number (ou texte) | Téléphone du client |
| `Volume_Mensuel` | Number | Volume estimé (demandes/mois) |
| `Total_Developpement` | Number | Total développement € HT |
| `Total_Mensuel` | Number | Charges mensuelles € |
| `Cout_Fixe` | Number | Part fixe des charges mensuelles € |
| `Cout_Par_Demande` | Decimal | Coût cumulé par demande € |
| `Nb_Modules` | Number | Nombre de modules sélectionnés |
| `Modules` | Long text | Liste lisible des modules (un par ligne) |
| `Modules_IDs` | Long text | IDs des modules séparés par virgule (machine) |
| `Langue` | Single line text | `fr` ou `en` |
| `Statut` | Single select | Valeurs suggérées : `nouveau`, `contacté`, `devis envoyé`, `signé`, `refusé`. Le code écrit `nouveau` à la création. |
| `Date` | DateTime | Date de la sélection (ISO) |

---

## 3. Variables d'environnement

Une fois les 2 tables créées, récupère leur **Table ID** (visible dans l'URL
NocoDB de la table, ou via API Token → Tables) et renseigne :

```env
# déjà existant, réutilisé tel quel
NOCODB_API_TOKEN=...
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_ID=...

# nouveau
NOCODB_FEATURES_TABLE_ID=xxxxxxxxxxxxx
NOCODB_AI_SUBMISSIONS_TABLE_ID=yyyyyyyyyyyyy
```

En production, ajoute ces 2 variables dans **Coolify** (UI, jamais dans le repo).

> Le code utilise la même base que les commandes :
> `https://a2db.a2cloud.link/api/v2/tables/{TABLE_ID}/records`
> et le même `NOCODB_API_TOKEN`. Assure-toi que le token a accès aux 2 nouvelles tables.

---

## 4. Récapitulatif des fichiers

| Fichier | Rôle |
|---|---|
| `data/custom-ai-features.csv` | Catalogue prêt à importer dans NocoDB |
| `data/custom-ai-features.json` | Même catalogue au format JSON (référence) |
| `app/[locale]/custom-ai/page.tsx` | Page Next.js (bilingue, noindex) |
| `components/custom-ai/Configurator.tsx` | Configurateur (client component) |
| `components/custom-ai/Configurator.module.css` | Design dédié |
| `app/api/custom-ai/features/route.ts` | Lecture du catalogue NocoDB |
| `app/api/custom-ai/submit/route.ts` | Enregistrement + notif Telegram |
| `lib/custom-ai/*` | Types, validation Zod, calcul des totaux |
