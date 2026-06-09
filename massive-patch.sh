#!/bin/bash

# Patchage MASSIF de TOUS les textes
FILES=$(find screens components hooks -name "*.tsx" -o -name "*.ts" 2>/dev/null)

echo "🔄 Patchage massif en cours..."

for FILE in $FILES; do
  [ ! -f "$FILE" ] && continue
  
  # Remplacements massifs (par ordre de spécificité croissante)
  sed -i "s/'+ Ajouter un site'/t('sites.addSiteBtn')/g" "$FILE"
  sed -i "s/'Ajouter un site'/t('sites.addSite')/g" "$FILE"
  sed -i "s/'Rechercher un site…'/t('sites.search')/g" "$FILE"
  sed -i "s/'Aucune donnée pour ce filtre. Ajoutez un site et laissez la surveillance tourner.'/t('sites.searchEmpty')/g" "$FILE"
  sed -i "s/'Aucun site surveillé'/t('sites.empty')/g" "$FILE"
  sed -i "s/'Ajoutez un site depuis l'\''onglet « Sites » pour démarrer la surveillance.'/t('sites.emptyMessage')/g" "$FILE"
  sed -i "s/'Mes sites'/t('sites.title')/g" "$FILE"
  
  sed -i "s/'Compte'/t('account.title')/g" "$FILE"
  sed -i "s/'Apparence'/t('account.theme')/g" "$FILE"
  sed -i "s/'Sécurité'/t('security.title')/g" "$FILE"
  sed -i "s/'Légal'/t('account.legal')/g" "$FILE"
  sed -i "s/'Activité du compte'/t('account.activity')/g" "$FILE"
  
  sed -i "s/'Fermer'/t('common.close')/g" "$FILE"
  sed -i "s/'Ajouter'/t('common.add')/g" "$FILE"
  sed -i "s/'Retirer'/t('common.remove')/g" "$FILE"
  sed -i "s/'Supprimer'/t('common.delete')/g" "$FILE"
  sed -i "s/'Copier'/t('modal.copy')/g" "$FILE"
  
  sed -i "s/'Système'/t('account.system')/g" "$FILE"
  sed -i "s/'Clair'/t('account.light')/g" "$FILE"
  sed -i "s/'Sombre'/t('account.dark')/g" "$FILE"
  
  sed -i "s/'Verrouillage par Face ID \/ code'/t('account.lock')/g" "$FILE"
  sed -i "s/'Double authentification (2FA)'/t('account.lock')/g" "$FILE"
  sed -i "s/'Activer'/t('modal.activate')/g" "$FILE"
  sed -i "s/'Désactiver'/t('modal.deactivate')/g" "$FILE"
  
  sed -i "s/'Application verrouillée'/t('lock.title')/g" "$FILE"
  sed -i "s/'Déverrouillez avec Face ID ou le code de votre iPhone.'/t('lock.subtitle')/g" "$FILE"
  sed -i "s/'Déverrouiller avec Face ID'/t('lock.faceId')/g" "$FILE"
  sed -i "s/'Utiliser le code'/t('lock.passcode')/g" "$FILE"
  sed -i "s/'Verrouillage indisponible'/t('lock.unavailable')/g" "$FILE"
  
  sed -i "s/'Pas de connexion internet'/t('network.offline')/g" "$FILE"
  sed -i "s/'Notifications désactivées'/t('network.notificationsDisabled')/g" "$FILE"
  
  sed -i "s/'Champs requis'/t('login.fieldsRequired')/g" "$FILE"
  sed -i "s/'Email requis'/t('login.emailRequired')/g" "$FILE"
  sed -i "s/'Mot de passe'/t('login.password')/g" "$FILE"
  sed -i "s/'Annuler'/t('common.cancel')/g" "$FILE"
  sed -i "s/'Enregistrer'/t('common.save')/g" "$FILE"
  
  sed -i "s/'Aucun incident — tout roule. 🎉'/t('overview.noIncidents')/g" "$FILE"
  sed -i "s/'Données indisponibles.'/t('overview.noData')/g" "$FILE"
  sed -i "s/'Derniers contrôles'/t('overview.lastChecks')/g" "$FILE"
  sed -i "s/'Activité récente'/t('overview.recentActivity')/g" "$FILE"
  
  sed -i "s/'Rapports'/t('reports.title')/g" "$FILE"
  sed -i "s/'Équipe'/t('team.title')/g" "$FILE"
  sed -i "s/'Aperçu'/t('overview.title')/g" "$FILE"
  
  sed -i "s/'Gestion d'\''équipe'/t('team.management')/g" "$FILE"
  sed -i "s/'Inviter un collaborateur'/t('team.inviteBtn')/g" "$FILE"
  sed -i "s/'Inviter'/t('team.invite')/g" "$FILE"
  sed -i "s/'Aucun collaborateur invité pour l'\''instant.'/t('team.noMembers')/g" "$FILE"
  sed -i "s/'Révoquer l'\''accès'/t('team.revokeBtn')/g" "$FILE"
  sed -i "s/'Accès retiré'/t('team.accessRemoved')/g" "$FILE"
  
  sed -i "s/'Déconnexion'/t('logout.title')/g" "$FILE"
  sed -i "s/'Se déconnecter'/t('logout.logout')/g" "$FILE"
  
  sed -i "s/'Exporter mes données (RGPD)'/t('account.exportData')/g" "$FILE"
  sed -i "s/'Partager ma page de statut'/t('account.shareStatus')/g" "$FILE"
  sed -i "s/'Tester une notification'/t('account.testNotif')/g" "$FILE"
  
  sed -i "s/'Politique de confidentialité'/t('account.privacy')/g" "$FILE"
  sed -i "s/'Conditions générales'/t('account.terms')/g" "$FILE"
  
  sed -i "s/'Inclus dans votre offre'/t('account.features')/g" "$FILE"
  
done

echo "✅ Patchage massif TERMINÉ!"
echo "📊 Fichiers patchés: $(find screens components hooks -name "*.tsx" -o -name "*.ts" 2>/dev/null | wc -l)"

