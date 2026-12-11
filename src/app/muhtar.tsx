import AsyncStorage from '@react-native-async-storage/async-storage';
import { openURL } from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuhtarAvatar } from '@/components/MuhtarAvatar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { backend } from '@/lib/backend';
import { useLang, useT } from '@/lib/i18n';
import { useMuhtarCharacter } from '@/lib/muhtar-character';
import { useProblemSync } from '@/lib/problem-sync';
import { useSession } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { MuhtarAnswer } from '@/lib/types';
import { uid } from '@/lib/uid';

type Turn = { id: string; question: string; answer?: MuhtarAnswer };

export default function MuhtarSheet() {
  const t = useT();
  const lang = useLang((state) => state.lang);
  const character = useMuhtarCharacter((state) => state.character);
  const userId = useSession((state) => state.profile?.id);
  const offline = useProblemSync((state) => state.online === false);
  const insets = useSafeAreaInsets();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const preferenceKey = `@hoodwell/muhtar/1/${userId}`;

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(preferenceKey)
      .then((value) => mounted && setEnabled(value === '1'))
      .catch(() => mounted && setEnabled(false));
    return () => {
      mounted = false;
      pending.current = null;
    };
  }, [preferenceKey]);

  async function changePreference(value: boolean) {
    setFailed(false);
    try {
      if (value) await AsyncStorage.setItem(preferenceKey, '1');
      else await AsyncStorage.removeItem(preferenceKey);
      pending.current = null;
      setDraft('');
      setTurns([]);
      setBusy(false);
      setEnabled(value);
    } catch {
      setFailed(true);
    }
  }

  async function ask() {
    const question = draft.trim();
    if (!enabled || !question || offline || pending.current) return;
    const id = uid();
    pending.current = id;
    setFailed(false);
    setBusy(true);
    setDraft('');
    setTurns((current) => [...current, { id, question }]);
    try {
      const answer = await backend.askMuhtar(question, lang);
      if (pending.current === id) setTurns((current) => current.map((turn) => turn.id === id ? { ...turn, answer } : turn));
    } catch {
      if (pending.current === id) {
        setTurns((current) => current.filter((turn) => turn.id !== id));
        setDraft(question);
        setFailed(true);
      }
    } finally {
      if (pending.current === id) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  if (enabled === null) return null;

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        onContentSizeChange={() => {
          if (turns.length) scroll.current?.scrollToEnd({ animated: true });
        }}
      >
        <View style={styles.heading}>
          <MuhtarAvatar size={64} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{t.muhtar.name[character]}</Text>
            <Text variant="caption">{t.muhtar.role}</Text>
          </View>
          <Pressable onPress={() => router.dismissTo('/')} accessibilityLabel={t.common.close} style={styles.close}>
            <Icon name="xmark" size={16} color={colors.ink} />
          </Pressable>
        </View>

        {failed ? <Text variant="caption" color={colors.open}>{t.muhtar.failed}</Text> : null}
        {!enabled ? (
          <View style={styles.card}>
            <Text variant="heading">{t.muhtar.introTitle}</Text>
            <Text>{t.muhtar.intro}</Text>
            <Text variant="caption">{t.muhtar.warning}</Text>
            <Button label={t.muhtar.start} onPress={() => changePreference(true)} />
            <Button label={t.muhtar.skip} variant="secondary" onPress={() => router.dismissTo('/')} />
          </View>
        ) : (
          <>
            {!turns.length ? (
              <View style={styles.examples}>
                <Text variant="eyebrow">{t.muhtar.examples}</Text>
                {t.muhtar.questions.map((question) => (
                  <Pressable key={question} onPress={() => setDraft(question)} style={styles.example}>
                    <Text>{question}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {turns.map(({ id, question, answer }) => (
              <View style={styles.turn} key={id}>
                <View style={styles.question}><Text>{question}</Text></View>
                {answer ? (
                  <View style={styles.card} accessibilityLiveRegion="polite">
                    {answer.status !== 'answered' ? <Text variant="bodyStrong">{t.muhtar.status[answer.status]}</Text> : null}
                    {answer.answer ? <Text>{answer.answer}</Text> : null}
                    {answer.inquiryId ? <Text variant="caption">{t.muhtar.reference(answer.inquiryId)}</Text> : null}
                    {!!answer.sources.length ? <Text variant="eyebrow">{t.muhtar.sources}</Text> : null}
                    {answer.sources.map((source) => {
                      const label = `${source.title} · ${source.institution}`;
                      const url = source.url;
                      return url && /^https?:\/\//i.test(url) ? (
                        <Pressable
                          key={label}
                          accessibilityRole="link"
                          onPress={() => void openURL(url).catch(() => setFailed(true))}
                          style={styles.source}
                        >
                          <Text variant="caption" color={colors.brand}>{label}</Text>
                        </Pressable>
                      ) : <Text variant="caption" key={label}>{label}</Text>;
                    })}
                    <Text variant="caption">{t.muhtar.warning}</Text>
                  </View>
                ) : <Text variant="caption" accessibilityLiveRegion="polite">{t.muhtar.writing}</Text>}
              </View>
            ))}
            {offline ? <Text variant="caption" color={colors.open}>{t.muhtar.offline}</Text> : null}
            <TextField
              label={t.muhtar.question}
              placeholder={t.muhtar.placeholder}
              autoCapitalize="sentences"
              counter={500}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={ask}
              returnKeyType="send"
              editable={!busy}
            />
            <Button
              label={t.muhtar.send}
              icon="paperplane.fill"
              loading={busy}
              disabled={offline || !draft.trim()}
              onPress={ask}
            />
            <Button label={t.muhtar.stop} variant="ghost" size="md" onPress={() => changePreference(false)} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 20, paddingTop: 28, gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.line },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 10 },
  examples: { gap: 8 },
  example: { padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  turn: { gap: 8 },
  question: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.neighbourSoft, borderRadius: radius.lg, padding: 12 },
  source: { paddingVertical: 5 },
});
