import type { ReactNode } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";
import { FocusedStatusBar } from "./FocusedStatusBar";
import { Text } from "./Text";

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  onRefresh?: () => Promise<void>;
  refreshing?: boolean;
};

export function Screen({
  eyebrow,
  title,
  subtitle,
  right,
  children,
  onRefresh,
  refreshing = false,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <FocusedStatusBar style="dark" />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.paper }}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 140 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.brand}
            />
          ) : undefined
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            {eyebrow ? <Text variant="eyebrow">{eyebrow}</Text> : null}
            <Text variant="display">{title}</Text>
            {subtitle ? <Text variant="body">{subtitle}</Text> : null}
          </View>
          {right}
        </View>
        {children}
      </ScrollView>
      {/* Kaydırılan içerik saat ve durum çubuğunun altında okunaksız kalmasın. */}
      <LinearGradient
        pointerEvents="none"
        colors={[colors.paper, colors.paper, "rgba(245,244,241,0)"]}
        locations={[0, 0.6, 1]}
        style={[styles.topFade, { height: insets.top + 18 }]}
      />
    </View>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.sectionHead}>
        <Text variant="eyebrow" color={colors.inkMuted}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text variant="caption" align="center">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, gap: 26 },
  topFade: { position: "absolute", top: 0, left: 0, right: 0 },
  header: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  empty: {
    padding: 20,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.line,
  },
});
