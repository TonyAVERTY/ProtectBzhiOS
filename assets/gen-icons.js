// Génère les icônes de l'app à partir du logo fourni (logo-source.png).
const sharp = require('sharp');
const path = require('path');

const dir = __dirname;
const src = path.join(dir, 'logo-source.png');
const BLUE = { r: 37, g: 99, b: 235 }; // #2563EB

async function run() {
  // iOS : carré opaque (pas d'alpha autorisé) 1024
  await sharp(src).resize(1024, 1024).flatten({ background: BLUE }).png().toFile(path.join(dir, 'icon.png'));

  // Android adaptive (foreground) + splash : on garde le visuel complet
  await sharp(src).resize(1024, 1024).png().toFile(path.join(dir, 'adaptive-icon.png'));
  await sharp(src).resize(1024, 1024).png().toFile(path.join(dir, 'splash-icon.png'));

  // Favicon web Expo
  await sharp(src).resize(48, 48).png().toFile(path.join(dir, 'favicon.png'));

  console.log('OK app : icon.png, adaptive-icon.png, splash-icon.png, favicon.png');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
