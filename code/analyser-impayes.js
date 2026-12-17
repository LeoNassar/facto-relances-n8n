// Nœud Code n8n « Analyser les impayés » (mode : Run Once for All Items).
// Entrée : une ligne par facture, lue depuis l'export « Suivi des paiements » de Facto.
// Sortie : une ligne par facture à relancer, avec son niveau de relance et un brouillon de message.
//
// Ce fichier est la source du code collé dans le workflow : il est testé par tests/test-analyser.js.

const settings = $('Paramètres').first().json;
const seuils = [
  { niveau: 3, jours: Number(settings.jours_relance_3), action: 'Appeler le client' },
  { niveau: 2, jours: Number(settings.jours_relance_2), action: 'Relance ferme par e-mail' },
  { niveau: 1, jours: Number(settings.jours_relance_1), action: 'Relance amicale par e-mail' },
];
const aujourdhui = settings.date_du_jour || new Date().toISOString().slice(0, 10);

// Les en-têtes du CSV peuvent commencer par le BOM UTF-8 : on le retire.
const propre = (ligne) => Object.fromEntries(
  Object.entries(ligne).map(([cle, valeur]) => [cle.replace(/^\uFEFF/, '').trim(), String(valeur ?? '').trim()])
);
// Facto écrit les montants avec une virgule (« 1500,00 ») : on les convertit en centimes entiers.
const centimes = (texte) => {
  if (!/^\d+(,\d{1,2})?$/.test(texte)) return null;
  const [euros, decimales = ''] = texte.split(',');
  return Number(euros) * 100 + Number(decimales.padEnd(2, '0'));
};
const euros = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + ' €';
const joursEntre = (debut, fin) => Math.round((Date.parse(fin) - Date.parse(debut)) / 86400000);
// Facto protège les cellules qui ressemblent à une formule avec une apostrophe : on l'enlève pour l'affichage.
const texte = (valeur) => valeur.replace(/^'(?=[=+\-@])/, '');

const relances = [];
const ignorees = [];
for (const item of $input.all()) {
  const f = propre(item.json);
  const numero = f['N° facture'];
  if (!numero) continue; // ligne vide en fin de fichier
  const reste = centimes(f['Reste TTC']);
  const date = f['Date facture'];

  if (f['Statut'] === 'À vérifier') { ignorees.push({ numero, raison: 'montant à vérifier dans Facto' }); continue; }
  if (reste === null) { ignorees.push({ numero, raison: `reste à payer illisible (« ${f['Reste TTC']} »)` }); continue; }
  if (reste === 0) continue; // payée ou avoir total
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    ignorees.push({ numero, raison: `date de facture illisible (« ${date} »)` }); continue;
  }
  const age = joursEntre(date, aujourdhui);
  if (age < 0) { ignorees.push({ numero, raison: 'date de facture dans le futur' }); continue; }
  const seuil = seuils.find((s) => age >= s.jours);
  if (!seuil) continue; // trop récente pour être relancée

  const client = texte(f['Client']);
  const chantier = texte(f['Chantier / chef de chantier']);
  const partiel = f['Statut'] === 'Partiellement payée';
  const objet = `Facture ${numero} : ${euros(reste)} restant à régler`;
  // Le workflow ne sait pas si une relance a déjà été envoyée : le message ne doit jamais l'affirmer.
  const facture = `la facture ${numero} du ${date.split('-').reverse().join('/')}${chantier ? ` (${chantier})` : ''}`;
  const message = [
    'Bonjour,',
    '',
    seuil.niveau === 1
      ? `Sauf erreur de notre part, ${facture} n'est pas encore entièrement réglée.`
      : `À ce jour, ${facture}, émise il y a ${age} jours, n'est toujours pas entièrement réglée.`,
    partiel
      ? `Nous avons bien reçu un premier règlement ; il reste ${euros(reste)} TTC à régler.`
      : `Le montant restant à régler est de ${euros(reste)} TTC.`,
    seuil.niveau === 1
      ? 'Si le règlement a déjà été effectué, merci de ne pas tenir compte de ce message.'
      : 'Merci de procéder au règlement dans les meilleurs délais, ou de nous contacter si vous rencontrez une difficulté.',
    '',
    'Cordialement,',
    settings.signature,
  ].join('\n');

  relances.push({ json: {
    numero, client, chantier, date_facture: date, jours: age,
    reste_centimes: reste, reste: euros(reste), partiel,
    niveau: seuil.niveau, action: seuil.action, objet, message,
  } });
}

relances.sort((a, b) => b.json.niveau - a.json.niveau || b.json.jours - a.json.jours);
// Les factures ignorées sont jointes au premier élément pour apparaître dans le rapport.
if (relances.length) relances[0].json.ignorees = ignorees;
return relances.length ? relances : [{ json: { aucune_relance: true, ignorees } }];
