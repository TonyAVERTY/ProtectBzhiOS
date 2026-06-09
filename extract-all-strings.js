const fs = require('fs');
const path = require('path');
const glob = require('glob');

// Récupérer toutes les chaînes non-traduites
const strings = new Set();

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Regex pour trouver les chaînes entre guillemets simples/doubles
  // mais PAS celles qui commencent par t(
  const regex = /(?<!t\()'([^']*)'|(?<!t\()\"([^\"]*)\"/g;
  let match;
  
  while ((match = regex.exec(content)) !== null) {
    const str = match[1] || match[2];
    
    // Filtrer les faux positifs
    if (str && 
        str.length > 2 &&  // Au moins 3 caractères
        !str.startsWith('import') &&
        !str.includes('://') &&  // URLs
        !str.includes('http') &&
        !str.includes('@') &&  // Emails
        !str.match(/^[a-z0-9\-]+$/) &&  // Variables
        !str.match(/^(fr|en|md|tsx|ts|js)$/) &&  // Extensions
        str.trim() !== '' &&
        str.trim().length > 1 &&
        /[a-zàâäéèêëïîôöùûüœæçA-ZÀÂÄÉÈÊËÏÎÔÖÙÛÜŒÆÇ]/.test(str)  // Contient au moins une lettre
    ) {
      strings.add(str.trim());
    }
  }
}

// Scanner tous les fichiers
glob.sync('screens/**/*.{tsx,ts}', { cwd: __dirname }).forEach(scanFile);
glob.sync('components/**/*.{tsx,ts}', { cwd: __dirname }).forEach(scanFile);
glob.sync('hooks/**/*.{tsx,ts}', { cwd: __dirname }).forEach(scanFile);

// Trier et afficher
const sorted = Array.from(strings).sort();
console.log(`\n📊 Total: ${sorted.length} textes uniques à traduire\n`);
sorted.slice(0, 50).forEach((s, i) => {
  console.log(`${i + 1}. "${s}"`);
});
console.log(`\n... et ${sorted.length - 50} autres\n`);

// Sauvegarder dans un fichier
fs.writeFileSync('all-strings.txt', sorted.join('\n'));
console.log('✅ Sauvegardé dans all-strings.txt');
