// Tests du code des nœuds n8n, sans lancer n8n : node tests/test-analyser.js
// On recrée ce que n8n fournit au nœud Code ($input et $('Paramètres')) et on vérifie les cas limites.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const source = (nom) => fs.readFileSync(path.join(racine, 'code', nom), 'utf8');

function lancer(nom, items, parametres) {
  const $input = { all: () => items.map((json) => ({ json })) };
  const $ = (noeud) => {
    assert.equal(noeud, 'Paramètres');
    return { first: () => ({ json: parametres }) };
  };
  return new Function('$input', '$', source(nom))($input, $).map((item) => item.json);
}

// Lecture simple du CSV de Facto (séparateur « ; », BOM UTF-8, aucune cellule entre guillemets dans l'exemple).
function lireCsv(fichier) {
  const [entete, ...lignes] = fs.readFileSync(fichier, 'utf8').split(/\r?\n/).filter(Boolean);
  const cles = entete.split(';');
  return lignes.map((ligne) => Object.fromEntries(ligne.split(';').map((v, i) => [cles[i], v])));
}

const parametres = {
  jours_relance_1: 30, jours_relance_2: 45, jours_relance_3: 60,
  date_du_jour: '2026-12-17', signature: 'Électricité Exemple',
};
const factures = lireCsv(path.join(racine, 'exemple', 'facto-suivi-paiements.csv'));
const resultat = lancer('analyser-impayes.js', factures, parametres);
const parNumero = Object.fromEntries(resultat.map((r) => [r.numero, r]));

// Le BOM du premier en-tête ne doit pas faire perdre les numéros de facture.
assert.ok(Object.keys(factures[0])[0].startsWith('\uFEFF'), 'le CSV d\'exemple doit commencer par un BOM');

// Les bonnes factures sont relancées, au bon niveau.
assert.deepEqual(resultat.map((r) => r.numero), ['FAC-2026-00089', 'FAC-2026-00101', 'FAC-2026-00112', 'FAC-2026-00118']);
assert.equal(parNumero['FAC-2026-00089'].niveau, 3);   // 138 jours
assert.equal(parNumero['FAC-2026-00101'].niveau, 3);   // 93 jours
assert.equal(parNumero['FAC-2026-00112'].niveau, 2);   // 58 jours
assert.equal(parNumero['FAC-2026-00118'].jours, 45);
assert.equal(parNumero['FAC-2026-00118'].niveau, 2);   // pile sur le seuil : le seuil est inclus
assert.equal(parNumero['FAC-2026-00131'], undefined);   // 22 jours : trop récente

// Paiement partiel : on relance seulement le reste, et le message le dit.
assert.equal(parNumero['FAC-2026-00112'].reste_centimes, 188000);
assert.match(parNumero['FAC-2026-00112'].message, /premier règlement/);

// Le workflow ne garde pas l'historique des envois : aucun message ne doit parler d'une relance précédente,
// et un paiement partiel ne doit pas être présenté comme « impayé ».
for (const r of resultat) {
  assert.doesNotMatch(r.message, /précédente relance|déjà relancé/i, `${r.numero} : relance précédente affirmée`);
  assert.doesNotMatch(r.message, /impayée/i, `${r.numero} : « impayée » contredit un éventuel paiement partiel`);
}
assert.match(parNumero['FAC-2026-00101'].message, /émise il y a 93 jours/);

// Factures non relancées : payée, trop récentes, à vérifier.
for (const numero of ['FAC-2026-00125', 'FAC-2026-00131', 'FAC-2026-00134', 'FAC-2026-00097']) {
  assert.ok(!parNumero[numero], `${numero} ne doit pas être relancée`);
}
assert.deepEqual(resultat[0].ignorees, [{ numero: 'FAC-2026-00097', raison: 'montant à vérifier dans Facto' }]);

// L'apostrophe anti-formule de Facto est retirée pour l'affichage.
assert.equal(parNumero['FAC-2026-00089'].client, '=Société Test');

// Données abîmées : signalées, jamais relancées par erreur.
const abimees = lancer('analyser-impayes.js', [
  { 'N° facture': 'A', 'Reste TTC': '12.50', 'Date facture': '2026-01-01', Statut: 'À régler' },
  { 'N° facture': 'B', 'Reste TTC': '100,00', 'Date facture': '01/01/2026', Statut: 'À régler' },
  { 'N° facture': 'C', 'Reste TTC': '100,00', 'Date facture': '2027-01-01', Statut: 'À régler' },
  { 'N° facture': '', 'Reste TTC': '', 'Date facture': '', Statut: '' },
], parametres);
assert.equal(abimees.length, 1);
assert.equal(abimees[0].aucune_relance, true);
assert.deepEqual(abimees[0].ignorees.map((i) => i.numero), ['A', 'B', 'C']);

// Le rapport reprend les relances et les factures à vérifier.
const $rapportEntree = resultat;
const [rapport] = lancer('construire-rapport.js', $rapportEntree, parametres);
assert.equal(rapport.nombre, 4);
assert.equal(rapport.fichier, 'relances-2026-12-17.md');
assert.match(rapport.rapport, /FAC-2026-00097 : montant à vérifier dans Facto/);
const [vide] = lancer('construire-rapport.js', abimees, parametres);
assert.equal(vide.nombre, 0);
assert.match(vide.rapport, /Aucune facture à relancer/);

console.log('Tous les tests passent.');
