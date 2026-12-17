// Assemble workflow/relances-factures.json à partir du code versionné dans code/.
// Usage : node build-workflow.js [dossier] [date_du_jour]
const fs = require('node:fs');
const path = require('node:path');
const code = (nom) => fs.readFileSync(path.join(__dirname, 'code', nom), 'utf8');
const dossier = process.argv[2] || 'C:/Facto/export';
const dateDuJour = process.argv[3] || '';
const sortie = process.argv[4] || path.join(__dirname, 'workflow', 'relances-factures.json');

const champ = (id, name, type, value) => ({ id, name, type, value });
const nodes = [
  { id: 'a1b2c3d4-0001-4000-8000-000000000001', name: 'Lancer à la main', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 0], parameters: {} },
  { id: 'a1b2c3d4-0002-4000-8000-000000000002', name: 'Chaque matin (lun.-ven., 8 h)', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 200],
    parameters: { rule: { interval: [{ field: 'cronExpression', expression: '0 8 * * 1-5' }] } } },
  { id: 'a1b2c3d4-0003-4000-8000-000000000003', name: 'Paramètres', type: 'n8n-nodes-base.set', typeVersion: 3.4, position: [240, 100],
    notes: 'Seuils en jours depuis la date de facture. Laisser date_du_jour vide pour utiliser la date du jour.',
    parameters: { assignments: { assignments: [
      champ('p1', 'dossier', 'string', dossier),
      champ('p2', 'jours_relance_1', 'number', 30),
      champ('p3', 'jours_relance_2', 'number', 45),
      champ('p4', 'jours_relance_3', 'number', 60),
      champ('p5', 'signature', 'string', 'Votre entreprise'),
      champ('p6', 'date_du_jour', 'string', dateDuJour),
    ] }, options: {} } },
  { id: 'a1b2c3d4-0004-4000-8000-000000000004', name: "Lire l'export Facto", type: 'n8n-nodes-base.readWriteFile', typeVersion: 1, position: [480, 100],
    parameters: { fileSelector: '={{ $json.dossier }}/facto-suivi-paiements.csv', options: {} } },
  { id: 'a1b2c3d4-0005-4000-8000-000000000005', name: 'Lire le CSV', type: 'n8n-nodes-base.extractFromFile', typeVersion: 1, position: [720, 100],
    parameters: { options: { delimiter: ';', headerRow: true } } },
  { id: 'a1b2c3d4-0006-4000-8000-000000000006', name: 'Analyser les impayés', type: 'n8n-nodes-base.code', typeVersion: 2, position: [960, 100],
    parameters: { jsCode: code('analyser-impayes.js') } },
  { id: 'a1b2c3d4-0007-4000-8000-000000000007', name: 'Construire le rapport', type: 'n8n-nodes-base.code', typeVersion: 2, position: [1200, 100],
    parameters: { jsCode: code('construire-rapport.js') } },
  { id: 'a1b2c3d4-0008-4000-8000-000000000008', name: 'Créer le fichier', type: 'n8n-nodes-base.convertToFile', typeVersion: 1.1, position: [1440, 100],
    parameters: { operation: 'toText', sourceProperty: 'rapport', options: { fileName: '={{ $json.fichier }}', encoding: 'utf8' } } },
  { id: 'a1b2c3d4-0009-4000-8000-000000000009', name: 'Enregistrer le rapport', type: 'n8n-nodes-base.readWriteFile', typeVersion: 1, position: [1680, 100],
    parameters: { operation: 'write',
      fileName: "={{ $('Paramètres').first().json.dossier }}/{{ $('Construire le rapport').first().json.fichier }}", options: {} } },
];
const suite = (a, b) => ({ [a]: { main: [[{ node: b, type: 'main', index: 0 }]] } });
const connections = Object.assign({},
  suite('Lancer à la main', 'Paramètres'),
  suite('Chaque matin (lun.-ven., 8 h)', 'Paramètres'),
  suite('Paramètres', "Lire l'export Facto"),
  suite("Lire l'export Facto", 'Lire le CSV'),
  suite('Lire le CSV', 'Analyser les impayés'),
  suite('Analyser les impayés', 'Construire le rapport'),
  suite('Construire le rapport', 'Créer le fichier'),
  suite('Créer le fichier', 'Enregistrer le rapport'),
);
const workflow = { name: 'Facto : relances des factures impayées', nodes, connections, active: false,
  settings: { executionOrder: 'v1', timezone: 'Europe/Paris' }, pinData: {}, meta: { templateCredsSetupCompleted: true } };
fs.writeFileSync(sortie, JSON.stringify(workflow, null, 2) + '\n');
console.log('Écrit :', sortie);
