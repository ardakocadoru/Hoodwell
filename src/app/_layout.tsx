import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold } from '@expo-google-fonts/geist';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack, useRootNavigationState } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AlertHost } from '@/components/AlertHost';
import { SheetCloseBar } from '@/components/SheetCloseBar';
import { backend } from '@/lib/backend';
import { useLang } from '@/lib/i18n';
import { useMuhtarCharacter } from '@/lib/muhtar-character';
import { notificationTarget } from '@/lib/notification-target';
import { startProblemSync } from '@/lib/problem-sync';
import { pushSupported, startPushRegistration } from '@/lib/push';
import { startLiveData, useData, useSession } from '@/lib/store';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

if (pushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });
}

const sheet = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
  headerShown: false,
  contentStyle: { backgroundColor: colors.paper },
} as const;

// Kendi kapatma düğmesi olmayan sayfalar web'de üstte kapatma çubuğuyla açılır (bkz. SheetCloseBar).
const webClose = Platform.OS === 'web' ? { headerShown: true, header: () => <SheetCloseBar /> } : {};

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });
  const status = useSession((s) => s.status);
  const userId = useSession((s) => s.profile?.id);
  const restore = useSession((s) => s.restore);
  const langReady = useLang((s) => s.hydrated);
  const lang = useLang((s) => s.lang);
  const navigationReady = Boolean(useRootNavigationState()?.key);
  const handledNotification = useRef<string | null>(null);

  useEffect(() => {
    restore();
    useLang.getState().hydrate();
    useMuhtarCharacter.getState().hydrate();
  }, [restore]);

  useEffect(() => backend.onSessionLost(() => useSession.getState().sessionLost()), []);

  useEffect(() => {
    if (fontsLoaded && langReady && status !== 'restoring') SplashScreen.hideAsync();
  }, [fontsLoaded, langReady, status]);

  useEffect(() => {
    if (status !== 'signedIn' || !userId) return;
    const stopSync = startProblemSync(userId, {
      delivered: ({ problem }) => {
        if (useSession.getState().profile?.id === userId) useData.getState().upsertProblem(problem);
      },
      reconnected: () => {
        const { refreshProblems, refreshOutages, refreshResolutions } = useData.getState();
        void refreshProblems();
        void refreshOutages();
        void refreshResolutions();
      },
    });
    const stopLiveData = startLiveData();
    return () => {
      stopSync();
      stopLiveData();
    };
  }, [status, userId]);

  useEffect(() => {
    if (!pushSupported || !langReady || status !== 'signedIn' || !userId) return;
    let active = true;
    const stop = startPushRegistration(userId, lang, () => active && useSession.getState().profile?.id === userId);
    return () => {
      active = false;
      stop();
    };
  }, [lang, langReady, status, userId]);

  useEffect(() => {
    if (!pushSupported || !navigationReady || status === 'restoring') return;
    function open(response: Notifications.NotificationResponse) {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      Notifications.clearLastNotificationResponse();
      const id = response.notification.request.identifier;
      if (handledNotification.current === id) return;
      handledNotification.current = id;
      if (useSession.getState().status !== 'signedIn') return;
      const target = notificationTarget(response.notification.request.content.data);
      if (target) router.push(target);
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    const recent = Notifications.getLastNotificationResponse();
    if (recent) open(recent);
    return () => subscription.remove();
  }, [navigationReady, status]);

  if (!fontsLoaded || !langReady || status === 'restoring') return null;

  const signedIn = status === 'signedIn';

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="report" options={{ ...sheet, sheetAllowedDetents: [0.92] }} />
          <Stack.Screen name="problem/[id]" options={{ ...sheet, sheetAllowedDetents: [0.6, 0.95], ...webClose }} />
          <Stack.Screen name="staff-roles" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="muhtar" options={{ ...sheet, sheetAllowedDetents: [0.95] }} />
          <Stack.Screen name="outage/[id]" options={{ ...sheet, sheetAllowedDetents: [0.5, 0.8], ...webClose }} />
          <Stack.Screen name="outage/edit" options={{ ...sheet, sheetAllowedDetents: [0.95], ...webClose }} />
        </Stack.Protected>
      </Stack>
      <AlertHost />
    </GestureHandlerRootView>
  );
}
