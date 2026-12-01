import { nativeMessage, translateNative, useNativeLocale, useNativeMessageState, useTranslation } from '@/i18n';


import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigationProp } from '@/navigation/types';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import { isInsecureUrl, useServerStore } from '@/api/server';
import { demoCredentials, isDemoConfigured } from '@/config/demo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useTheme } from '@/theme';
import { borderRadius, fontSize, fontWeight, spacing } from '@/theme/tokens';
import { PrimaryButton, TextField } from '@/components/common/AppUI';
import { EmptyState } from '@/components/common/StateScreens';

function normalizeUrl(input: string) {
  const trimmed = input.trim();
  const url = new URL(trimmed);
  return url.toString().replace(/\/$/, '');
}

export default function ServerConfigScreen({
  embedded = false,
  disabled = false,
  onReadyChange,
}: {
  embedded?: boolean;
  disabled?: boolean;
  onReadyChange?: (ready: boolean) => void;
}) {
  const titleLocale = useNativeLocale();
  const navigation = useNavigation<RootNavigationProp<'ServerSetup'>>();
  React.useLayoutEffect(() => {
    if (!embedded) navigation.setOptions({ title: translateNative('native.992d78618ce5a620'), headerShown: false });
  }, [navigation, titleLocale, embedded]);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { setServerConnected, serverConnected, loading, login } = useAuth();
  const { showToast } = useToast();
  const storedUrl = useServerStore(state => state.serverUrl);
  const [serverUrl, setServerUrl] = useState(storedUrl ?? '');
  const [error, setError] = useNativeMessageState('');
  /**
   * Set once the built-in demo entry point has been tried and could not sign
   * the user in. The demo credentials are baked in at build time, so nobody
   * watching can type them; without this flag the embedded screen would keep
   * offering that one-tap button as the only action and leave the user with no
   * way back to the ordinary connection form.
   */
  const [demoFailure, setDemoFailure] = useState<{ serverUrl: string } | null>(null);

  /**
   * Drops the demo server so the startup gates fall back to manual entry.
   *
   * Clearing the stored URL is what unblocks the gates: AuthContext watches
   * `serverUrl` and resets `loading`, `serverConnected` and the session the
   * moment it goes empty (AuthContext.tsx). Only a URL the app wrote for the
   * demo counts as disposable — one that was typed by hand still belongs to
   * the user, so there the field is merely blanked for them to correct.
   */
  const forceServer = () => {
    const disposable =
      demoFailure?.serverUrl != null && demoFailure.serverUrl === storedUrl;
    if (disposable) {
      void useServerStore.getState().clearServerUrl();
    } else {
      setServerUrl('');
    }
    setDemoFailure(null);
    setError('');
  };

  useEffect(() => {
    if (storedUrl) {
      setServerUrl(storedUrl);
    }
  }, [storedUrl]);

  const connectMutation = useMutation({
    onMutate: () => setDemoFailure(null),
    mutationFn: async () => {
      setError('');
      const normalized = normalizeUrl(serverUrl);
      await useServerStore.getState().setServerUrl(normalized);
      try {
        const status = await api.getAuthStatus();
        setServerConnected(true);
        return status;
      } catch (mutationError) {
        await useServerStore.getState().clearServerUrl();
        throw mutationError;
      }
    },
    onSuccess: () => {
      showToast(nativeMessage('native.9065f81fe5b7eb53'), 'success');
      // RootNavigator automatically handles navigation based on auth state
    },
    onError: (mutationError: Error) => {
      setError(mutationError.message || nativeMessage('native.55719db16dfe438e'));
      showToast(nativeMessage('native.df9a9d2cedce22b6'), 'error');
    },
  });

  /**
   * Connects to the built-in demo instance and signs in automatically.
   *
   * `demoCredentials()` is called here rather than reading `demoConfig` while
   * rendering so the module stays the single seam for specs: the real module
   * freezes whatever the bundler inlined, which would otherwise leak the CI
   * secrets into any test that renders this screen.
   */
  const demoMutation = useMutation({
    mutationFn: async () => {
      setError('');
      const demo = demoCredentials();
      await useServerStore.getState().setServerUrl(demo.url);
      try {
        await api.getAuthStatus();
        const result = await login(demo.username, demo.password);
        if (result.requires_2fa) {
          throw new Error(
            translateNative('native.f492ddb542e57130'),
          );
        }
        await useServerStore.getState().setDemoMode(true);
        setServerConnected(true);
      } catch (mutationError) {
        await useServerStore.getState().clearServerUrl();
        throw mutationError;
      }
    },
    onSuccess: () => {
      setDemoFailure(null);
      showToast(nativeMessage('native.9467d8471c5bbd03'), 'success');
    },
    onError: (mutationError: Error) => {
      // Remember what was just attempted. `onReadyChange` keys the startup gate
      // on `serverConnected`, and a failed demo login leaves that false
      // forever, so offering the fallback screen is the only thing that can
      // release the user from it.
      setDemoFailure({ serverUrl: demoCredentials().url });
      setError(mutationError.message || nativeMessage('native.1760122192f776c5'));
      showToast(nativeMessage('native.87328f4a81f3980a'), 'error');
    },
  });

  // A startup that cannot show a button still tries the built-in demo on its
  // own, because that is the identity baked into this build and nobody holding
  // the phone can type it. A user who dismissed it, or who already has a server
  // of their own, is never asked again.
  const autoDemoTried = React.useRef(false);
  useEffect(() => {
    if (!embedded || autoDemoTried.current || disabled || loading) return;
    if (serverConnected || storedUrl || demoFailure) return;
    if (!isDemoConfigured()) return;
    autoDemoTried.current = true;
    void demoMutation.mutate();
    // demoMutation is intentionally omitted: it is a fresh object every render
    // and the effect must run exactly once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, disabled, loading, serverConnected, storedUrl, demoFailure]);

  const busy = disabled || Boolean(loading) || connectMutation.isPending || demoMutation.isPending;
  const ready = Boolean(
    storedUrl && storedUrl === serverUrl.trim().replace(/\/+$/, '') &&
    serverConnected && !loading && !busy,
  );
  useEffect(() => { onReadyChange?.(ready); }, [onReadyChange, ready]);

  /** Shows a demo mode confirmation dialog before connecting. */
  function handleDemo() {
    Alert.alert(
      translateNative('native.92b556c76ada2257'),
      translateNative('native.4ebb1acebcd8f536'),
      [
        { get text() { return translateNative('common.cancel'); }, style: 'cancel' },
        {
          get text() { return translateNative('native.3bc5f77ba542ea87'); },
          style: 'destructive',
          onPress: () => void demoMutation.mutate(),
        },
      ],
    );
  }

  /** Initiates connection, showing a warning if the URL uses plain HTTP */
  function handleConnect() {
    let normalized: string;
    try {
      normalized = normalizeUrl(serverUrl);
    } catch {
      setError(nativeMessage('native.55719db16dfe438e'));
      return;
    }
    if (isInsecureUrl(normalized)) {
      Alert.alert(
        translateNative('native.5aab1d54c4e71f40'),
        translateNative('native.9d8d9534c518bca4'),
        [
          { get text() { return translateNative('common.cancel'); }, style: 'cancel' },
          {
            get text() { return translateNative('native.4d36e2e601c11a70'); },
            style: 'destructive',
            onPress: () => connectMutation.mutate(),
          },
        ],
      );
    } else {
      connectMutation.mutate();
    }
  }

  /**
   * The two startup states the embedded screen owns, kept apart from the
   * connection form so they never compete for the same pixels.
   *
   * This screen used to hold the form hostage: whether it rendered was decided
   * by demo configuration and stored-server state instead of by whether a
   * connection was actually in progress. Two dead ends followed. When a demo
   * sign-in failed, the gate that had rendered this screen keyed on
   * `serverConnected`, which a failure never sets, so the screen went on
   * offering the one-tap demo button forever — a server name nobody holding the
   * phone can log into, with no route back to the ordinary form. When the demo
   * was not configured at all, the screen sat on a message whose "try again"
   * could not change anything.
   *
   * So the form is the default and these states are the exception: they appear
   * only while an attempt is genuinely in flight, or right after one failed,
   * and every one of them ends in something the user can act on.
   */
  if (embedded && (Boolean(demoFailure) || demoMutation.isPending)) {
    const failed = demoFailure !== null;
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]} testID="server-setup-fallback">
        {failed ? null : <ActivityIndicator testID="connecting-spinner" />}
        <EmptyState
          icon="📡"
          title={failed ? t('serverSetup.demoFailedTitle') : t('serverSetup.connecting')}
          message={failed ? t('serverSetup.demoFailedBody') : storedUrl || undefined}
        />
        {failed ? (
          <Text style={[styles.demoHint, { color: colors.textTertiary }]}>
            {demoFailure.serverUrl}
          </Text>
        ) : null}
        {failed ? (
          <View style={styles.demoOptionsRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('serverSetup.useOwnServer')}
              onPress={forceServer}
              testID="manual-setup-button"
              style={styles.textButton}
            >
              <Text style={[styles.demoHint, { color: colors.accent }]}>
                {t('serverSetup.useOwnServer')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('serverSetup.tryDemoAgain')}
              onPress={() => void demoMutation.mutate()}
              disabled={busy}
              testID="demo-retry-button"
              style={styles.textButton}
            >
              <Text style={[styles.demoHint, { color: colors.accent }]}>
                {t('serverSetup.tryDemoAgain')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('serverSetup.signInManually')}
            onPress={() => connectMutation.reset()}
            testID="cancel-connect-button"
            style={styles.textButton}
          >
            <Text style={[styles.demoHint, { color: colors.textSecondary }]}>
              {t('serverSetup.signInManually')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={!embedded && Platform.OS === 'ios' ? 'padding' : undefined}
      style={embedded ? styles.embedded : [styles.container, { backgroundColor: colors.background }]}
    >
      <View
        style={embedded ? styles.embedded : [
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        {!embedded ? <>
        <Image
          source={require('../../assets/images/bambuddy-logo.png')}
          style={styles.logoImage}
          resizeMode="contain"
        />
        <Text style={[styles.title, { color: colors.text }]}>
          {translateNative('native.5c4db6d9e74be876')}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {translateNative('native.868cbc8ebae6e3f1')}</Text>
        </> : null}
        <TextField
          label={translateNative('native.301fd81a82ae3258')}
          value={serverUrl}
          onChangeText={setServerUrl}
          editable={!busy}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://bambuddy.example.com"
        />
        {/* ATS posture: NSAllowsLocalNetworking permits cleartext HTTP only to
           local/private-network addresses. Public servers must use HTTPS. */}
        {isInsecureUrl(serverUrl.trim()) ? (
          <Text style={[styles.warning, { color: colors.warning }]}>
            {translateNative('native.5192dddfd9302eb9')}</Text>
        ) : null}
        {error ? (
          <Text style={[styles.error, { color: colors.error }]}>{error}</Text>
        ) : null}
        <PrimaryButton
          label={translateNative('native.5fde9a627feaf209')}
          onPress={() => navigation.navigate('Scanner', { mode: 'server' })}
          variant="secondary"
          disabled={busy}
        />
        {!embedded || !ready ? <PrimaryButton
          label={connectMutation.isPending ? translateNative('native.ca729717d0f94e46') : translateNative('common.connect')}
          onPress={handleConnect}
          loading={connectMutation.isPending}
          disabled={serverUrl.trim().length === 0 || busy}
        /> : null}
        {isDemoConfigured() && (!embedded || !storedUrl) ? (
          <View style={styles.demoSection}>
            <View
              style={[styles.divider, { backgroundColor: colors.cardBorder }]}
            />
            <Text style={[styles.demoHint, { color: colors.textSecondary }]}>
              {translateNative('native.28f6ee3360c9d1e8')}</Text>
            <PrimaryButton
              label={
                demoMutation.isPending ? translateNative('native.d37028b8c42b6555') : translateNative('native.b09aabd1e0e9bcd2')
              }
              onPress={handleDemo}
              variant="secondary"
              loading={demoMutation.isPending}
              disabled={busy}
            />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  embedded: {
    gap: spacing.lg,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    borderWidth: 1,
    borderRadius: borderRadius['2xl'],
    padding: spacing.xl,
    gap: spacing.lg,
  },
  logo: {
    fontSize: fontSize['3xl'],
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  logoImage: {
    width: 120,
    height: 120,
    alignSelf: 'center',
  },
  title: {
    fontSize: fontSize['2xl'],
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: fontSize.base,
    textAlign: 'center',
    lineHeight: 22,
  },
  error: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    textAlign: 'center',
  },
  warning: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    textAlign: 'center',
  },
  demoSection: {
    gap: spacing.md,
  },
  divider: {
    height: 1,
  },
  demoHint: {
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
  demoOptionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  textButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
});
