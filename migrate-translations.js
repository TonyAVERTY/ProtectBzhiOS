/**
 * Script de migration des textes hardcodés vers les traductions.
 * Usage: node migrate-translations.js
 */

const fs = require('fs');
const path = require('path');

// Mapping des textes français → clés de traduction
const replacements = {
  // Login
  "'Email requis'": "'Email requis', 'info'",
  "'Mot de passe requis'": "'Mot de passe requis', 'info'",
  "'Les mots de passe ne correspondent pas.'": "'Les mots de passe ne correspondent pas.'",
  "'Adresse email invalide.'": "'Adresse email invalide.'",
  "'Vérifiez votre boîte mail'": "'Vérifiez votre boîte mail'",
  '"Un email de confirmation vous a été envoyé. Confirmez votre adresse puis connectez-vous."': '"Un email de confirmation vous a été envoyé. Confirmez votre adresse puis connectez-vous."',
  "'Email non confirmé'": "'Email non confirmé'",
  '"Confirmez votre adresse email avant de vous connecter. Vérifiez votre boîte mail."': '"Confirmez votre adresse email avant de vous connecter. Vérifiez votre boîte mail."',
  "'Connexion'": "'Connexion'",
  "'La connexion Apple n\\'a pas pu être finalisée.'": "'La connexion Apple n\\'a pas pu être finalisée.'",
  "'Connexion Apple échouée.'": "'Connexion Apple échouée.'",
  "'Connexion Google échouée.'": "'Connexion Google échouée.'",
  "'Connexion externe échouée.'": "'Connexion externe échouée.'",
  "'Erreur'": "'Erreur'",
  "'Une erreur est survenue. Réessayez.'": "'Une erreur est survenue. Réessayez.'",

  // Account / Settings
  "'Réglages enregistrés'": "t('account.settingsSaved')",
  "'Préférences enregistrées'": "t('account.settingsSaved2')",
  "'Verrouillage par Face ID / code'": "t('account.lock')",
  "'Double authentification (2FA)'": "t('account.twoFaEnabled') or t('account.twoFaDisabled')",
  "'Activée — un code est demandé à la connexion.'": "t('account.twoFaEnabled')",
  "'Ajoutez un code temporaire à la connexion (Google Authenticator, Authy…).'": "t('account.twoFaDisabled')",
  "'Désactiver'": "t('account.disable2fa')",
  "'Activer'": "t('account.enable2fa')",
  "'Déconnecter les autres appareils'": "t('account.sessionsRevoked')",
  "'Activité du compte'": "'Activité du compte'",
  "'Légal'": "'Légal'",
  "'Politique de confidentialité'": "'Politique de confidentialité'",
  "'Conditions générales'": "'Conditions générales'",
  "'Exporter mes données (RGPD)'": "t('account.exportData')",
  "'Partager ma page de statut'": "'Partager ma page de statut'",
  "'Tester une notification'": "'Tester une notification'",
  "'Se déconnecter'": "t('logout.logout')",
  "'Zone de danger'": "'Zone de danger'",
  "'La suppression de votre compte est définitive et irréversible.'": "'La suppression de votre compte est définitive et irréversible.'",
  "'Supprimer mon compte'": "t('account.deleteAccount')",

  // 2FA Modal
  "'Activer la 2FA'": "'Activer la 2FA'",
  "'Désactiver la 2FA'": "'Désactiver la 2FA'",
  "'1. Ajoutez ce compte dans votre app d\\'authentification (ou saisissez la clé) :'": "'1. Ajoutez ce compte dans votre app d\\'authentification (ou saisissez la clé) :'",
  "'Ouvrir mon app d\\'authentification'": "'Ouvrir mon app d\\'authentification'",
  "'2. Entrez le code à 6 chiffres généré :'": "'2. Entrez le code à 6 chiffres généré :'",
  "'Entrez un code de votre app d\\'authentification pour confirmer.'": "'Entrez un code de votre app d\\'authentification pour confirmer.'",
  "'Code requis'": "t('account.twoFaCodeRequired')",
  "'Code incorrect'": "t('account.twoFaCodeInvalid')",
  "'Clé copiée dans le presse-papiers'": "t('account.copiedToClipboard')",
  "'Aucune app d\\'authentification trouvée.'": "'Aucune app d\\'authentification trouvée.'",

  // Sites
  "'Mes sites'": "t('sites.title')",
  "'Ajouter un site'": "t('sites.addSite')",
  "'Site ajouté à la surveillance'": "t('sites.siteAdded')",
  "'Site supprimé'": "t('sites.siteDeleted')",
  "'Adresse requise'": "t('sites.urlRequired')",
  "'Réordonnancement impossible.'": "t('sites.reorderFailed')",

  // Logout
  "'Déconnexion'": "t('logout.title')",
  "'Voulez-vous vous déconnecter ?'": "t('logout.confirm')",

  // Dialogs/Alerts
  "'Déconnecter les autres appareils'": "'Déconnecter les autres appareils'",
  "'Vous resterez connecté sur cet appareil. Tous les autres seront déconnectés. Continuer ?'": "'Vous resterez connecté sur cet appareil. Tous les autres seront déconnectés. Continuer ?'",
  "'Supprimer mon compte'": "'Supprimer mon compte'",
  "'Cette action est définitive. Tous vos sites, alertes et données seront supprimés, et votre abonnement éventuel sera annulé. Continuer ?'":
    "'Cette action est définitive. Tous vos sites, alertes et données seront supprimés, et votre abonnement éventuel sera annulé. Continuer ?'",
  "'Confirmer la suppression'": "'Confirmer la suppression'",
  "'Voulez-vous vraiment supprimer définitivement votre compte SecureBzh ?'": "'Voulez-vous vraiment supprimer définitivement votre compte SecureBzh ?'",
  "'Oui, supprimer'": "'Oui, supprimer'",

  // Toast / Errors
  "'Impossible de démarrer la configuration.'": "t('account.twoFaSetupFailed')",
  "'Code incorrect.'": "t('account.twoFaCodeInvalid2')",
  "'Double authentification activée'": "t('account.twoFaEnabled')",
  "'Double authentification désactivée'": "t('account.twoFaDisabled')",
  "'Autres appareils déconnectés'": "t('account.sessionsRevoked')",
  "'Export impossible.'": "t('account.exportFailed')",
  "'Préparation de votre export…'": "t('account.dataExporting')",
  "'Action impossible.'": "t('common.action')",
};

// Parcourir les fichiers TypeScript/TSX
const screensDir = path.join(__dirname, 'screens');
const componentDir = path.join(__dirname, 'components');

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;

  for (const [search, replace] of Object.entries(replacements)) {
    if (content.includes(search)) {
      // Remplacer seulement si c'est vraiment un texte à traduire (pas une clé déjà en place)
      if (!replace.startsWith('t(')) {
        // C'est un texte français non-traduit → passer
        console.log(`⚠️  ${filePath}: "${search}" — besoin de traduction manuelle`);
        continue;
      }
      content = content.replace(new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), replace);
      modified = true;
    }
  }

  if (modified) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Patché: ${filePath}`);
  }

  return modified;
}

// Process screens
if (fs.existsSync(screensDir)) {
  fs.readdirSync(screensDir).forEach((file) => {
    if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      processFile(path.join(screensDir, file));
    }
  });
}

// Process components
if (fs.existsSync(componentDir)) {
  fs.readdirSync(componentDir).forEach((file) => {
    if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      processFile(path.join(componentDir, file));
    }
  });
}

console.log('\n✨ Migration des traductions terminée !');
