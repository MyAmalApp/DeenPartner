import { ComponentProps, ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleProp, Text, TextInput, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useApp } from './store';
import { F } from './theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const Icon = ({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) => {
  const { c } = useApp();
  return <MaterialCommunityIcons name={name} size={size} color={color ?? c.green} />;
};
export function T({ size = 14, w = 'med', color, style, ...p }: TextProps & { size?: number; w?: 'med' | 'bold' | 'black'; color?: string; style?: StyleProp<TextStyle> }) {
  const { c } = useApp();
  return <Text {...p} style={[{ fontFamily: F[w], fontSize: size, color: color ?? c.text }, style]} />;
}
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useApp();
  return <View style={[{ backgroundColor: c.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: c.line, gap: 12 }, style]}>{children}</View>;
}
export function Tap({ children, style, label, ...p }: ComponentProps<typeof Pressable> & { children: ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} {...p} style={({ pressed }) => [style, pressed && { opacity: 0.65, transform: [{ scale: 0.97 }] }]}>{children}</Pressable>;
}
export function Chip({ label, on, onPress, grow }: { label: string; on?: boolean; onPress: () => void; grow?: boolean }) {
  const { c } = useApp();
  return (
    <Tap onPress={onPress} accessibilityState={{ selected: on }} style={{ minHeight: 42, paddingHorizontal: 15, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.green : c.soft, flexGrow: grow ? 1 : 0 }}>
      <T w="bold" color={on ? c.onGreen : c.green}>{label}</T>
    </Tap>
  );
}
export function Section({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const { c } = useApp();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, minHeight: 32 }}>
      <T size={18} w="black" accessibilityRole="header">{title}</T>
      {action && <Tap onPress={onPress} style={{ paddingVertical: 8 }}><T w="bold" color={c.green}>{action} →</T></Tap>}
    </View>
  );
}
export function Bar({ value, max }: { value: number; max: number }) {
  const { c } = useApp();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.gold, width: `${Math.min(100, max ? (value / max) * 100 : 0)}%` }} />
    </View>
  );
}
export function Check({ label, sub, on, onPress, onRemove, last }: { label: string; sub?: string; on: boolean; onPress: () => void; onRemove?: () => void; last?: boolean }) {
  const { c } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Tap onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} label={label} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 50 }}>
        <Icon name={on ? 'check-circle' : 'circle-outline'} size={25} color={on ? c.green : c.muted} />
        <View style={{ flex: 1 }}>
          <T size={15} w="bold" color={on ? c.muted : c.text} style={on && { textDecorationLine: 'line-through' }}>{label}</T>
          {!!sub && <T size={12} color={c.muted}>{sub}</T>}
        </View>
      </Tap>
      {onRemove && <Tap onPress={onRemove} label={`Remove ${label}`} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={18} color={c.muted} /></Tap>}
    </View>
  );
}
// A drop-down: shows only the chosen option until it is opened.
export function Select<K extends string>({ label, value, options, onChange, search, placeholder, anywhere }: { label: string; value: K; options: { id: K; name: string }[]; onChange: (id: K) => void; search?: string; placeholder?: string; anywhere?: boolean }) {
  const { c } = useApp();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const chosen = options.find(o => o.id === value)?.name ?? '';
  // Long lists get a search box; typing narrows them.
  const shown = search ? options.filter(o => { const name = o.name.toLowerCase(), q = find.trim().toLowerCase(); return anywhere ? name.includes(q) : name.startsWith(q); }) : options;
  return (
    <View style={{ flexGrow: 1, minWidth: 140, gap: 6 }}>
      <T size={11} w="bold" color={c.muted}>{label}</T>
      <Tap label={`${label}: ${chosen || placeholder || ''}`} accessibilityState={{ expanded: open }} onPress={() => { setOpen(!open); setFind(''); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 46, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderColor: open ? c.green : c.line }}>
        <T w={chosen ? 'black' : 'med'} color={chosen ? c.text : c.muted} numberOfLines={1} style={{ flex: 1 }}>{chosen || placeholder}</T>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} />
      </Tap>
      {open && (
        <View style={{ borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
          {search && <TextInput accessibilityLabel={search} value={find} onChangeText={setFind} placeholder={search} placeholderTextColor={c.muted} autoCorrect={false} style={{ minHeight: 44, paddingHorizontal: 14, color: c.text, fontFamily: F.med, borderBottomWidth: 1, borderColor: c.line }} />}
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 280 }}>
          {shown.map(o => (
            <Tap key={o.id} label={o.name} accessibilityState={{ selected: o.id === value }} onPress={() => { onChange(o.id); setOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46, paddingHorizontal: 14, backgroundColor: o.id === value ? c.soft : 'transparent' }}>
              <T w={o.id === value ? 'black' : 'med'}>{o.name}</T>
              {o.id === value && <Icon name="check" size={18} />}
            </Tap>
          ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
// Choices side by side in one slim row.
export function Segments<K extends string | number>({ value, options, onChange }: { value: K; options: { id: K; name: string }[]; onChange: (id: K) => void }) {
  const { c } = useApp();
  return (
    <View style={{ flexDirection: 'row', padding: 3, gap: 3, borderRadius: 12, backgroundColor: c.soft }}>
      {options.map(x => (
        <Tap key={x.id} label={x.name} accessibilityState={{ selected: x.id === value }} onPress={() => onChange(x.id)} style={{ flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: x.id === value ? c.green : 'transparent' }}>
          <T size={12} w="bold" color={x.id === value ? c.onGreen : c.green}>{x.name}</T>
        </Tap>
      ))}
    </View>
  );
}
