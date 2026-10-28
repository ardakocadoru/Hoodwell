import { useIsFocused } from 'expo-router';
import { StatusBar, type StatusBarStyle } from 'expo-status-bar';

/**
 * Sekmeler arka planda açık kaldığı için durum çubuğunu yalnızca görünen ekran belirler;
 * aksi halde en son açılan sekmenin rengi diğerlerinde de kalır.
 */
export function FocusedStatusBar({ style }: { style: StatusBarStyle }) {
  return useIsFocused() ? <StatusBar style={style} /> : null;
}
