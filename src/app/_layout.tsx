import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold } from '@expo-google-fonts/geist';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useLang } from '@/lib/i18n';
import { startProblemSync } from '@/lib/problem-sync';
import { startLiveData, useData, useSession } from '@/lib/store';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

const sheet = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
  headerShown: false,
  contentStyle: { backgroundColor: colors.paper },
} as const;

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

  useEffect(() => {
    restore();
    useLang.getState().hydrate();
  }, [restore]);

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
          <Stack.Screen name="problem/[id]" options={{ ...sheet, sheetAllowedDetents: [0.6, 0.95] }} />
          <Stack.Screen name="muhtar" options={{ ...sheet, sheetAllowedDetents: [0.72] }} />
          <Stack.Screen name="outage/[id]" options={{ ...sheet, sheetAllowedDetents: [0.5, 0.8] }} />
          <Stack.Screen name="outage/edit" options={{ ...sheet, sheetAllowedDetents: [0.95] }} />
        </Stack.Protected>
      </Stack>
    </GestureHandlerRootView>
  );
}
