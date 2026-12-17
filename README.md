# Relances de factures impayées avec n8n

Un workflow [n8n](https://n8n.io/) qui lit chaque matin l'export « Suivi des paiements » de [Facto](https://github.com/LeoNassar/facto), repère les factures impayées depuis trop longtemps et prépare les relances : un rapport avec, pour chaque facture, le niveau de relance et un message prêt à envoyer.

## Le besoin

Un artisan facture, puis oublie de relancer. Les retards de paiement pèsent sur sa trésorerie, mais vérifier chaque semaine qui doit encore payer, et depuis combien de temps, est une tâche répétitive que personne n'a envie de faire.

Ce workflow s'en charge : l'artisan ouvre le rapport du jour, copie les messages et envoie ses relances.

## Ce que fait le workflow

```
Chaque matin (lun.-ven., 8 h) ─┐
                               ├─► Paramètres ─► Lire l'export Facto ─► Lire le CSV
Lancer à la main ──────────────┘
      ─► Analyser les impayés ─► Construire le rapport ─► Créer le fichier ─► Enregistrer le rapport
```

| Retard depuis la date de facture | Niveau | Action proposée |
|---|---|---|
| 30 jours et plus | 1 | Relance amicale par e-mail |
| 45 jours et plus | 2 | Relance ferme par e-mail |
| 60 jours et plus | 3 | Appeler le client |

Les seuils, la signature et le dossier se règlent dans le nœud **Paramètres**.

## Fiabilité : ce qui est vérifié

Une relance envoyée à tort à un client qui a payé, c'est pire que pas de relance. Le workflow est donc prudent :

- **Montants en centimes entiers** : `1500,00` devient `150000`, sans calcul en nombres à virgule.
- **Paiements partiels** : seul le **reste** est relancé, et le message mentionne le premier règlement.
- **Factures « À vérifier »** dans Facto : jamais relancées, listées à part dans le rapport.
- **Données abîmées** (montant ou date illisible, date dans le futur) : jamais relancées, signalées à la main.
- **BOM UTF-8** de l'export Facto et **apostrophe anti-formule** (`'=Société`) : gérés.
- **Seuils inclus** : une facture à 45 jours pile passe bien au niveau 2.

Le code des deux nœuds Code est dans [`code/`](code/) et testé sans lancer n8n :

```powershell
node tests/test-analyser.js
```

Le workflow complet a aussi été exécuté dans n8n sur le CSV d'exemple : voir [`exemple/relances-2026-12-17.md`](exemple/relances-2026-12-17.md).

## Installer et lancer

1. Lancer n8n en local (Node.js 22 ou plus) :
   ```powershell
   npx n8n
   ```
   puis ouvrir `http://localhost:5678`.
2. **Workflows › Import from File** : choisir [`workflow/relances-factures.json`](workflow/relances-factures.json).
3. Dans **Paramètres**, indiquer le dossier où vous enregistrez l'export de Facto (`facto-suivi-paiements.csv`, bouton **Exporter en CSV** du suivi des paiements).
4. Cliquer sur **Execute workflow** : le rapport `relances-AAAA-MM-JJ.md` est créé dans ce même dossier.
5. Activer le workflow pour qu'il tourne chaque matin.

> [!NOTE]
> n8n n'autorise la lecture et l'écriture de fichiers que dans certains dossiers. Si le nœud « Lire l'export Facto » refuse le chemin, lancez n8n avec la variable `N8N_RESTRICT_FILE_ACCESS_TO` pointant vers votre dossier d'export.

## Pistes d'évolution

- Envoyer le rapport par e-mail à l'artisan (nœud **Send Email**).
- Ajouter l'e-mail du client à l'export de Facto pour envoyer les relances directement, après validation.
- Faire reformuler les messages par un modèle d'IA local (Ollama), avec relecture humaine avant envoi.

## Structure

```
facto-relances-n8n/
├── workflow/relances-factures.json   le workflow, à importer dans n8n
├── code/                             le code des nœuds Code, versionné et testé
├── tests/test-analyser.js            tests des cas limites (Node.js, sans dépendance)
├── exemple/                          un export Facto fictif et le rapport obtenu
└── build-workflow.js                 assemble le JSON du workflow à partir de code/
```
