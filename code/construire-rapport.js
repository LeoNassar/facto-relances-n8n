// Nœud Code n8n « Construire le rapport » (mode : Run Once for All Items).
// Entrée : la sortie de « Analyser les impayés ». Sortie : un seul élément avec le rapport en Markdown.

const settings = $('Paramètres').first().json;
const aujourdhui = settings.date_du_jour || new Date().toISOString().slice(0, 10);
const lignes = $input.all().map((item) => item.json);
const relances = lignes.filter((l) => !l.aucune_relance);
const ignorees = lignes.flatMap((l) => l.ignorees || []);
const euros = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + ' €';
const total = relances.reduce((somme, r) => somme + r.reste_centimes, 0);
const cellule = (v) => String(v).replace(/\|/g, '\\|');

const rapport = [
  `# Relances de factures du ${aujourdhui.split('-').reverse().join('/')}`,
  '',
  relances.length
    ? `**${relances.length} facture(s) à relancer**, pour un total de **${euros(total)} TTC**.`
    : 'Aucune facture à relancer aujourd\'hui.',
  '',
];
if (relances.length) {
  rapport.push('| Niveau | Facture | Client | Retard | Reste TTC | Action |', '|---|---|---|---|---|---|');
  for (const r of relances) {
    rapport.push(`| ${r.niveau} | ${cellule(r.numero)} | ${cellule(r.client)} | ${r.jours} j | ${r.reste} | ${r.action} |`);
  }
  rapport.push('', '## Messages prêts à envoyer', '');
  for (const r of relances) {
    rapport.push(`### ${r.numero} · ${r.client}`, '', `**Objet :** ${r.objet}`, '', '```text', r.message, '```', '');
  }
}
if (ignorees.length) {
  rapport.push('## À vérifier à la main', '');
  for (const i of ignorees) rapport.push(`- ${i.numero} : ${i.raison}`);
  rapport.push('');
}

return [{ json: {
  date: aujourdhui,
  nombre: relances.length,
  total: euros(total),
  rapport: rapport.join('\n'),
  fichier: `relances-${aujourdhui}.md`,
} }];
