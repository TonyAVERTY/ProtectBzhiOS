import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import Text from '../components/Text';
import TextInput from '../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

import * as api from '../services/api';
import { ThemeColors, API_ORIGIN, FORGOT_PASSWORD_URL } from '../config';

WebBrowser.maybeCompleteAuthSession();

type Mode = 'login' | 'register';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const { colors, scheme } = useTheme();
  
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [twoFA, setTwoFA] = useState(false);
  const [code, setCode] = useState('');

  const isLogin = mode === 'login';

  useEffect(() => {
    // « Se connecter avec Apple » natif n'est dispo que sur iOS 13+.
    AppleAuthentication.isAvailableAsync()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Champs requis', 'Veuillez renseigner votre email et votre mot de passe.');
      return;
    }
    if (!isLogin && password !== passwordConfirm) {
      Alert.alert('Mot de passe', 'Les mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const result = await api.login(email.trim(), password);
        if (result.requires_2fa) {
          setCode('');
          setTwoFA(true); // étape de vérification du code
        } else {
          signIn(result.user);
        }
      } else {
        const result = await api.register(email.trim(), password, passwordConfirm);
        if (result.pending_verification) {
          Alert.alert(
            'Vérifiez votre boîte mail',
            "Un email de confirmation vous a été envoyé. Confirmez votre adresse puis connectez-vous.",
          );
          setMode('login');
          setPassword('');
          setPasswordConfirm('');
        }
      }
    } catch (e: any) {
      if (e?.payload?.pending_verification) {
        Alert.alert(
          'Email non confirmé',
          "Confirmez votre adresse email avant de vous connecter. Vérifiez votre boîte mail.",
        );
      } else {
        Alert.alert('Erreur', e?.message || 'Une erreur est survenue. Réessayez.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Accepte le code en paramètre pour l'auto-validation à la saisie du 6e chiffre
  // (l'état `code` serait périmé dans le onChangeText).
  const handleVerify2FA = async (value?: string) => {
    const theCode = (value ?? code).trim();
    if (theCode.length < 6) {
      Alert.alert('Entrez le code à 6 chiffres.', 'Entrez le code à 6 chiffres de votre application d\'authentification.');
      return;
    }
    setLoading(true);
    try {
      const result = await api.verify2FA(theCode);
      signIn(result.user);
    } catch (e: any) {
      setCode('');
      Alert.alert('Code incorrect', e?.message || 'Vérifiez le code et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  // Connexion Apple NATIVE (feuille iOS, sans navigateur).
  const handleAppleNative = async () => {
    setLoading(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        Alert.alert('Déconnexion', "La connexion Apple n'a pas pu être finalisée.");
        return;
      }

      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ');

      const result = await api.loginApple(
        credential.identityToken,
        fullName || undefined,
        credential.email || undefined
      );
      // 2FA active sur le compte : passer à l'étape code (comme le login email).
      if (result.requires_2fa) {
        setCode('');
        setTwoFA(true);
        return;
      }
      signIn(result.user);
    } catch (e: any) {
      // L'utilisateur a annulé la feuille : on ne montre pas d'erreur.
      if (e?.code !== 'ERR_REQUEST_CANCELED' && e?.code !== 'ERR_CANCELED') {
        Alert.alert('Erreur', e?.message || 'Connexion Apple échouée.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setLoading(true);
    try {
      // URL de retour vers l'app : securebzh://auth en build, exp://… dans Expo Go.
      const redirectUri = Linking.createURL('auth');
      const startUrl = `${API_ORIGIN}/auth/${provider}.php?return=${encodeURIComponent(redirectUri)}`;

      // preferEphemeralSession évite le dialogue iOS « Expo souhaite utiliser
      // securebzh.fr pour se connecter » : la session n'accède pas aux cookies
      // de Safari, donc iOS ouvre directement l'écran de connexion.
      const result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUri, {
        preferEphemeralSession: true,
      });

      if (result.type === 'success' && result.url) {
        const { queryParams } = Linking.parse(result.url);
        const session = queryParams?.session as string | undefined;
        const csrf = queryParams?.csrf as string | undefined;
        const requires2FA = queryParams?.requires_2fa === '1';

        if (requires2FA && session) {
          // 2FA active : stocker la session « en attente » et demander le code.
          await api.beginOAuth2FA(session);
          setCode('');
          setTwoFA(true);
        } else if (session && csrf) {
          const user = await api.completeOAuth(session, csrf);
          signIn(user);
        } else {
          Alert.alert('Déconnexion', "La connexion n'a pas pu être finalisée.");
        }
      }
      // result.type === 'cancel' / 'dismiss' : l'utilisateur a fermé, on ne fait rien.
    } catch (e: any) {
      Alert.alert('Erreur', e?.message || 'Connexion externe échouée.');
    } finally {
      setLoading(false);
    }
  };

  if (twoFA) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.logoContainer}>
              <Text style={styles.logoText}>
                Secure<Text style={styles.logoHighlight}>Bzh</Text>
              </Text>
            </View>
            <Text style={[styles.subtitle, { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 6 }]}>
              {'Vérification en deux étapes'}
            </Text>
            <Text style={styles.subtitle}>{"Entrez le code à 6 chiffres affiché dans votre application d'authentification."}</Text>
            <TextInput
              style={[styles.input, { textAlign: 'center', letterSpacing: 8, fontSize: 24 }]}
              placeholder="000000"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={code}
              onChangeText={(v) => {
                setCode(v);
                // Auto-validation dès le 6e chiffre (standard des écrans de code).
                if (v.trim().length === 6 && !loading) handleVerify2FA(v);
              }}
              textContentType="oneTimeCode"
              autoFocus
              editable={!loading}
            />
            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={() => handleVerify2FA()}
              disabled={loading}
            >
              {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{'Vérifier'}</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setTwoFA(false);
                setCode('');
              }}
              style={{ marginTop: 16, alignItems: 'center' }}
            >
              <Text style={{ color: colors.textFaint, fontWeight: '600' }}>Annuler</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoContainer}>
            <Text style={styles.logoText}>
              Secure<Text style={styles.logoHighlight}>Bzh</Text>
            </Text>
            <Text style={styles.subtitle}>{'Surveillance de sites en temps réel'}</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>{'Email'}</Text>
            <TextInput
              style={styles.input}
              placeholder="vous@exemple.fr"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              // Autofill iOS : propose les identifiants du trousseau.
              textContentType="emailAddress"
              autoComplete="email"
              value={email}
              onChangeText={setEmail}
              editable={!loading}
            />

            <Text style={styles.label}>{'Mot de passe'}</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              // Connexion : mot de passe du trousseau. Inscription : iOS propose
              // un mot de passe fort et l'enregistre.
              textContentType={isLogin ? 'password' : 'newPassword'}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChangeText={setPassword}
              editable={!loading}
            />

            {isLogin && (
              <TouchableOpacity
                onPress={() => !loading && WebBrowser.openBrowserAsync(FORGOT_PASSWORD_URL)}
                style={styles.forgotLink}
                hitSlop={8}
              >
                <Text style={styles.forgotLinkText}>Mot de passe oublié ?</Text>
              </TouchableOpacity>
            )}

            {!isLogin && (
              <>
                <Text style={styles.label}>{'Confirmer le mot de passe'}</Text>
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry
                  textContentType="newPassword"
                  autoComplete="new-password"
                  value={passwordConfirm}
                  onChangeText={setPasswordConfirm}
                  editable={!loading}
                />
              </>
            )}

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>
                  {isLogin ? 'Se connecter' : 'Créer un compte'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>{'ou'}</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.oauthBtn, loading && styles.buttonDisabled]}
            onPress={() => handleOAuth('google')}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.oauthIcon}>G</Text>
            <Text style={styles.oauthText}>{'Continuer avec Google'}</Text>
          </TouchableOpacity>

          {appleAvailable && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={
                scheme === 'light'
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                  : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              }
              cornerRadius={12}
              style={styles.appleBtn}
              onPress={handleAppleNative}
            />
          )}

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              {isLogin ? 'Pas encore de compte ? ' : 'Déjà un compte ? '}
              <Text
                style={styles.footerLink}
                onPress={() => !loading && setMode(isLogin ? 'register' : 'login')}
              >
                {isLogin ? 'Créer un compte' : 'Se connecter'}
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  logoContainer: { marginBottom: 40, alignItems: 'center' },
  logoText: { fontSize: 32, fontWeight: '800', color: colors.text },
  logoHighlight: { color: colors.primary },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 8 },
  form: { marginBottom: 16 },
  label: {
    fontSize: 13,
    color: colors.textSoft,
    fontWeight: '600',
    marginBottom: 6,
    marginLeft: 2,
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: colors.text,
    marginBottom: 16,
    fontSize: 16,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.textFaint, paddingHorizontal: 14, fontSize: 13 },
  oauthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 12,
  },
  oauthBtnApple: { backgroundColor: '#000000', borderColor: '#000000' },
  appleBtn: { width: '100%', height: 50, marginBottom: 12 },
  oauthIcon: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    marginRight: 10,
  },
  oauthIconApple: { color: '#FFFFFF', fontSize: 18, marginRight: 8 },
  oauthText: { color: colors.textSoft, fontSize: 15, fontWeight: '600' },
  oauthTextApple: { color: '#FFFFFF' },
  footer: { marginTop: 24, alignItems: 'center' },
  footerText: { color: colors.textFaint, fontSize: 14 },
  footerLink: { color: colors.primary, fontWeight: '700' },
  forgotLink: { alignSelf: 'flex-end', marginTop: -8, marginBottom: 12 },
  forgotLinkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
});
