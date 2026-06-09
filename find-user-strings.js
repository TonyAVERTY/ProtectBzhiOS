const fs = require('fs');
const glob = require('glob');

const strings = new Map();

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Chercher les textes dans les contextes utilisateur
  const patterns = [
    /Alert\.alert\(\s*['"](.*?)['"],/g,           // Alert.alert("Titre",
    /showToast\(\s*['"](.*?)['"],/g,              // showToast("Message",
    /<Text[^>]*>([^<{]*[A-Za-zàâäéèêëïîôöùûüœæçÀÂÄÉÈÊËÏÎÔÖÙÛÜŒÆÇ][^<{]*)<\/Text>/g,  // <Text>Texte</Text>
    /placeholder=["']([^"']*[A-Za-zàâäéèêëïîôöùûüœæçÀÂÄÉÈÊËÏÎÔÖÙÛÜŒÆÇ][^"']*)['"]/g,
    /label:\s*["']([^"']*[A-Za-zàâäéèêëïîôöùûüœæçÀÂÄÉÈÊËÏÎÔÖÙÛÜŒÆÇ][^"']*)['"]/g,
  ];
  
  patterns.forEach(regex => {
    let match;
    while ((match = regex.exec(content)) !== null) {
      const str = match[1]?.trim();
      if (str && str.length > 2 && !str.startsWith('t(') && str.length < 200) {
        if (!strings.has(str)) {
          strings.set(str, filePath);
        }
      }
    }
  });
}

// Scanner
glob.sync('screens/**/*.{tsx,ts}').forEach(scanFile);
glob.sync('components/**/*.{tsx,ts}').forEach(scanFile);
glob.sync('hooks/**/*.{tsx,ts}').forEach(scanFile);

const sorted = Array.from(strings.keys()).sort();
console.log(`\n✨ ${sorted.length} textes utilisateur à traduire:\n`);
sorted.forEach((s, i) => {
  console.log(`${i + 1}. "${s}"`);
});
