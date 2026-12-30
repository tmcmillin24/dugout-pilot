import { webWorkspaceLayout } from '@/lib/responsive-layout';
import { useTabBarScroll } from './tab-bar-scroll';
import { useRulesAssistant } from '@/providers/rules-assistant-provider';
import { BrandWordmark } from './brand-wordmark';
import { DisplayText } from './sports-type';
import { SymbolView } from 'expo-symbols';
import { Link, router, usePathname } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Team } from '@/lib/teams';

export const palette = { canvas: '#F1F3F5', panel: '#FFFFFF', raised: '#E8EDF1', line: '#D8DFE5', ink: '#082E4B', muted: '#637182', accent: '#F45C1B', badgeSurface: '#FFF0E8', error: '#B3261E', cardInk: '#082E4B', cardMuted: '#637182', cardLine: '#E4E8EC', cardTint: '#FFF0E8', navy: '#082E4B', white: '#FFFFFF' };
const icons = {
  openWindow: { ios: 'arrow.up.right.square', android: 'open_in_new', web: 'open_in_new' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  home: { ios: 'house', android: 'home', web: 'home' },
  teams: { ios: 'person.2', android: 'groups', web: 'groups' },
  link: { ios: 'link', android: 'link', web: 'link' },
  account: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  arrow: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  back: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  ball: { ios: 'baseball', android: 'sports_baseball', web: 'sports_baseball' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  book: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  unlock: { ios: 'lock.open', android: 'lock_open', web: 'lock_open' },
  shield: { ios: 'checkmark.shield', android: 'verified_user', web: 'verified_user' },
  menu: { ios: 'line.3.horizontal', android: 'menu', web: 'menu' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  trash: { ios: 'trash', android: 'delete_outline', web: 'delete_outline' },
  chat: { ios: 'bubble.left.and.bubble.right', android: 'chat_bubble_outline', web: 'chat_bubble_outline' },
  upload: { ios: 'square.and.arrow.up', android: 'upload_file', web: 'upload_file' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  send: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  settings: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
} as const;
export type IconName = keyof typeof icons;
export function Icon({ name, color = palette.muted, size = 22 }: { name: IconName; color?: ComponentProps<typeof SymbolView>['tintColor']; size?: number }) {
  return <SymbolView name={icons[name]} tintColor={color} size={size} style={{ width: size, height: size }} />;
}
export function Screen({ title, subtitle, children, back = false, onRefresh, trailing, titleAction, hideTitle = false, scrollRef, scrollEnabled = true, onScroll }: { title: string; eyebrow?: string; subtitle?: string; children: ReactNode; back?: boolean; onRefresh?: () => Promise<void>; trailing?: ReactNode; titleAction?:ReactNode; hideTitle?: boolean; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>; scrollEnabled?: boolean; onScroll?: ScrollViewProps['onScroll'] }) {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const tablet = width >= 768;
  const roomy = width >= 600;
  const insets = useSafeAreaInsets();
  const windowControlsInset = Platform.OS === 'ios' && Platform.isPad && insets.top < 24 ? 26 : 0;
  const [refreshing, setRefreshing] = useState(false);
  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const assistant = useRulesAssistant();
  const showNavigation = !['/team-create', '/team-join', '/team-invite'].includes(pathname);
  const webLayout = Platform.OS === 'web' ? webWorkspaceLayout(width) : undefined;
  const inlineNavigation = !!webLayout?.inlineNavigation;
  const showMenuButton = !!webLayout && !inlineNavigation && showNavigation;
  const menuOpen = showMenuButton && openMenuPath === pathname;
  useEffect(() => {
    if (!menuOpen || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuPath(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);
  const roomyActions = roomy && (!webLayout || webLayout.desktop);
  const hasBottomNav = showNavigation && !webLayout;
  const horizontalLayout = webLayout && { maxWidth: webLayout.maxWidth, paddingHorizontal: webLayout.gutter };
  const barHeight = 66 + Math.max(insets.bottom, 10);
  const tabScroll = useTabBarScroll(hasBottomNav, barHeight, onScroll);
  return <SafeAreaView edges={['top', 'left', 'right']} style={ui.screen}>
    <View style={webLayout && ui.webToolbarShell}>
      <View style={[
        ui.toolbar,
        { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: tablet ? 32 : roomy ? 24 : 16,
          height: (tablet ? 88 : 78) + windowControlsInset, paddingTop: windowControlsInset },
        horizontalLayout, webLayout && ui.webToolbar,
      ]}>
        {back && <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} style={ui.headerButton}>
          <Icon name="back" color={palette.ink} size={20} />
        </Pressable>}
        <BrandWordmark style={inlineNavigation ? ui.desktopBrand : ui.brandGroup} />
        {inlineNavigation && showNavigation && <WebNavigation pathname={pathname} compact={!webLayout?.desktop} />}
        <View style={ui.toolbarEnd}>
          {assistant && <Pressable accessibilityRole="button" accessibilityLabel="Ask the rules assistant" onPress={() => assistant.show()}
            style={[ui.assistantButton, roomyActions && { minWidth: 148, minHeight: 50, paddingHorizontal: 16, gap: 9, flexDirection: 'row' }]}>
            <Icon name="chat" color={palette.ink} size={roomyActions ? 28 : 18} />
            <Text style={[ui.assistantLabel, roomyActions && { fontSize: 12, lineHeight: 14, letterSpacing: 0.6 }]}>{roomyActions ? 'ASK DUGOUT' : 'ASK\nDUGOUT'}</Text>
          </Pressable>}
          {trailing ?? <Pressable accessibilityRole="button" accessibilityLabel="Open account" onPress={() => { if (pathname !== '/account') router.navigate('/account'); }}
            style={[ui.headerButton, roomyActions && { minWidth: 62, minHeight: 62, marginLeft: 10 }]}>
            <Icon name="account" color={palette.ink} size={roomyActions ? 40 : 25} />
          </Pressable>}
          {showMenuButton && <Pressable accessibilityRole="button" accessibilityLabel={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            accessibilityState={{ expanded: menuOpen }} onPress={() => setOpenMenuPath(menuOpen ? null : pathname)} style={[ui.headerButton, ui.webMenuToggle, menuOpen && ui.webMenuLinkSelected]}>
            <Icon name={menuOpen ? 'close' : 'menu'} color={palette.ink} size={24} />
          </Pressable>}
        </View>
      </View>
      {menuOpen && <View style={[ui.webMenuPosition, {right: webLayout?.gutter}]}>
        <WebNavigation pathname={pathname} onSelect={() => setOpenMenuPath(null)} />
      </View>}
    </View>
    <KeyboardAvoidingView style={ui.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} scrollEnabled={scrollEnabled} onScroll={tabScroll.onScroll} scrollEventThrottle={16} style={{ backgroundColor: palette.canvas }} contentContainerStyle={[ui.content, roomy && { maxWidth: 1180, paddingHorizontal: tablet ? 32 : 24, paddingTop: tablet ? 28 : 24, paddingBottom: 40, gap: 24 }, hasBottomNav && { paddingBottom: (roomy ? 40 : 28) + barHeight }, horizontalLayout]} keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} tintColor={palette.accent} onRefresh={() => { setRefreshing(true); void onRefresh().finally(() => setRefreshing(false)); }} /> : undefined}>
        {!hideTitle && <View style={ui.intro}>{titleAction?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}><DisplayText accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[ui.title,{flex:1,minWidth:0}]}>{title.toUpperCase()}</DisplayText><View style={{flexShrink:0}}>{titleAction}</View></View>:<DisplayText accessibilityRole="header" style={ui.title}>{title.toUpperCase()}</DisplayText>}{subtitle && <Text style={ui.subtitle}>{subtitle}</Text>}</View>}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    {menuOpen && <Pressable accessible={false} tabIndex={-1} style={ui.webMenuBackdrop} onPress={() => setOpenMenuPath(null)} />}
    {hasBottomNav && <BottomNavigation pathname={pathname} hidden={tabScroll.hidden} inset={insets.bottom} height={barHeight}/>}
  </SafeAreaView>;
}
const bottomDestinations = [
  { path: '/', title: 'Home', icon: 'home' },
  { path: '/lineups', title: 'Lineups', icon: 'ball' },
  { path: '/practice', title: 'Practice', icon: 'clock' },
  { path: '/integrations', title: 'Imports', icon: 'upload' },
  { path: '/teams', title: 'Teams', icon: 'teams' },
] as const;

function WebNavigation({ pathname, compact = false, onSelect }: { pathname: string; compact?: boolean; onSelect?: () => void }) {
  const dropdown = !!onSelect;
  return <View accessibilityRole="navigation" accessibilityLabel="Main navigation" style={dropdown ? ui.webMenu : [ui.desktopNav, compact && ui.desktopNavCompact]}>
    {bottomDestinations.map(destination => <WebNavigationLink key={destination.path} destination={destination}
      selected={pathname === destination.path} dropdown={dropdown} onSelect={onSelect} />)}
  </View>;
}

function WebNavigationLink({ destination, selected, dropdown, onSelect }: {
  destination: typeof bottomDestinations[number]; selected: boolean; dropdown: boolean; onSelect?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return <Link href={destination.path} asChild>
    <Pressable accessibilityRole="link" accessibilityState={{ selected }} onPress={onSelect}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={StyleSheet.flatten([
        dropdown ? ui.webMenuLink : ui.desktopLink,
        selected && (dropdown ? ui.webMenuLinkSelected : ui.desktopLinkSelected),
        hovered && !selected && (dropdown ? ui.webMenuLinkHovered : ui.desktopLinkHovered),
        focused && ui.webLinkFocused,
      ])}>
      {dropdown && <Icon name={destination.icon} color={selected ? ui.webLinkLabelSelected.color : palette.navy} size={17} />}
      <Text style={[ui.webLinkLabel, dropdown && ui.webMenuLinkLabel, (selected || hovered) && ui.webLinkLabelSelected]}>{destination.title}</Text>
      {dropdown && selected && <Icon name="check" color={ui.webLinkLabelSelected.color} size={16} />}
    </Pressable>
  </Link>;
}

function BottomNavigation({ pathname, hidden, inset, height }: {
  pathname: string; hidden: boolean; inset: number; height: number;
}) {
  const [keyboard, setKeyboard] = useState(() => Keyboard.isVisible());
  const [reduceMotion, setReduceMotion] = useState(false);
  const [progress] = useState(() => new Animated.Value(1));
  const collapsed = hidden || keyboard;
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); }).catch(() => {});
    return () => { mounted = false; show.remove(); hide.remove(); motion.remove(); };
  }, []);
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: collapsed ? 0 : 1,
      duration: reduceMotion ? 0 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [collapsed, reduceMotion, progress]);

  return <View pointerEvents={collapsed ? 'none' : 'box-none'} accessibilityElementsHidden={collapsed}
    importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height, overflow: 'hidden' }}>
    <Animated.View style={{ transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>
    <View accessibilityRole="tablist" style={{ height, flexDirection: 'row', backgroundColor: palette.panel,
      borderTopWidth: 1, borderTopColor: palette.line, paddingBottom: Math.max(inset, 10) }}>
      {bottomDestinations.map(destination => {
        const selected = pathname === destination.path;
        const color = selected ? palette.ink : palette.muted;
        return <Pressable key={destination.path} accessibilityRole="tab" accessibilityState={{ selected }}
          onPress={() => { if (!selected) router.navigate(destination.path); }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingTop: 8 }}>
          <View style={{ width: 20, height: 3, backgroundColor: selected ? palette.accent : 'transparent' }}/>
          <Icon name={destination.icon} color={color}/>
          <Text style={{ color, fontSize: 10, fontWeight: '800' }}>{destination.title}</Text>
        </Pressable>;
      })}
    </View>
    </Animated.View>
  </View>;
}

export function SectionHeading({title}:{title:string}){return <View style={ui.sectionHeader}><View style={ui.sectionMarker}/><DisplayText accessibilityRole="header" style={ui.sectionTitle}>{title.toUpperCase()}</DisplayText></View>;}
export function Section({ title, children, style }: { title: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[ui.section,style]}><SectionHeading title={title}/>{children}</View>;
}
export function Panel({ children, style,accent }: { children: ReactNode; style?: StyleProp<ViewStyle>;accent?:'navy'|'orange' }) { return <View style={[ui.panel,accent&&{borderTopWidth:3,borderTopColor:accent==='navy'?palette.navy:palette.accent},style]}>{children}</View>; }
export function Button({ children, onPress, secondary = false, disabled = false, style }: { children: ReactNode; onPress: () => void; secondary?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} onPress={onPress} disabled={disabled} style={({ pressed }) => [ui.button, secondary && ui.secondary, style, (pressed || disabled) && ui.dim]}><Text style={[ui.buttonText, secondary && ui.secondaryText]}>{children}</Text></Pressable>;
}
export function MenuRow({ title, description, onPress, last = false, end }: { icon: IconName; title: string; description?: string; onPress?: () => void; last?: boolean; end?: ReactNode }) {
  const content = <><View style={ui.rowCopy}><DisplayText style={[ui.rowTitle,{fontSize:22,lineHeight:25}]}>{title.toUpperCase()}</DisplayText>{description && <Text style={ui.rowDescription}>{description}</Text>}</View>{end ?? (onPress ? <Text style={{color:palette.cardMuted,fontSize:20}}>›</Text> : null)}</>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [ui.menuRow, !last && ui.divider, pressed && ui.dim]}>{content}</Pressable> : <View style={[ui.menuRow, !last && ui.divider]}>{content}</View>;
}
export function AccessBadge({ team }: { team: Team }) {
  const label = team.test_access ? 'TEST ACCESS' : { trial: 'PRO TRIAL', active: 'ACTIVE', pending: 'PENDING', expired: 'TRIAL ENDED', suspended: 'SUSPENDED' }[team.access_status];
  return <View style={[ui.badge, !['trial', 'active'].includes(team.access_status) && ui.badgeMuted]}><Text style={ui.badgeText}>{label}</Text></View>;
}
export function StatusMessage({ text, error = false }: { text: string; error?: boolean }) { return text ? <Text accessibilityLiveRegion="polite" style={[ui.message, error && ui.error]}>{text}</Text> : null; }
export function Loading() { return <View style={ui.loading}><ActivityIndicator color={palette.accent} accessibilityLabel="Loading teams" /></View>; }
export const ui = StyleSheet.create({
  flex: { flex: 1 }, screen: { flex: 1, backgroundColor: palette.panel }, content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 28, gap: 22, backgroundColor: palette.canvas, width: '100%', maxWidth: 720, alignSelf: 'center', flexGrow: 1 },
  toolbar: { height: 78, backgroundColor: palette.panel, borderBottomWidth: 1, borderBottomColor: palette.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }, brandGroup: { flex: 1, maxWidth: 218, minWidth: 0, justifyContent: 'center' }, toolbarEnd: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' }, assistantButton: { minWidth: 60, minHeight: 44, paddingHorizontal: 9, borderRadius: 12, backgroundColor: palette.badgeSurface, borderWidth: 1, borderColor: '#F5C6AD', alignItems: 'center', justifyContent: 'center', gap: 2 }, assistantLabel: { color: palette.ink, fontSize: 8, lineHeight: 9, textAlign: 'center', fontWeight: '800', letterSpacing: 0.6 }, headerButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  webToolbarShell: { zIndex: 20, borderBottomWidth: 1, borderBottomColor: palette.line, backgroundColor: palette.panel },
  webToolbar: { borderBottomWidth: 0, height: 76, gap: 8 },
  webMenuToggle: { marginLeft: 4, backgroundColor: palette.canvas, borderRadius: 10, borderWidth: 1, borderColor: palette.line },
  webMenuBackdrop: { position: 'absolute', top: 76, right: 0, bottom: 0, left: 0, zIndex: 10, backgroundColor: '#00142635' },
  webMenuPosition: { position: 'absolute', top: 67, width: 212, maxWidth: '90%' },
  webMenu: { backgroundColor: palette.panel, padding: 5, gap: 1, borderWidth: 1, borderColor: palette.line, borderRadius: 12, boxShadow: '0 12px 30px rgba(8,46,75,0.19)' },
  webMenuLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  desktopBrand: { width: 170, flexShrink: 0, justifyContent: 'center' },
  desktopNav: { flexDirection: 'row', alignItems: 'center', gap: 24, marginLeft: 32 },
  desktopNavCompact: { gap: 12, marginLeft: 14 },
  desktopLink: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  desktopLinkSelected: { borderBottomColor: palette.accent },
  desktopLinkHovered: { borderBottomColor: '#F4BA9B' },
  webMenuLinkSelected: { backgroundColor: palette.badgeSurface },
  webMenuLinkHovered: { backgroundColor: palette.canvas },
  webLinkFocused: { borderBottomColor: palette.navy },
  webLinkLabel: { color: palette.navy, fontSize: 14, fontWeight: '700' },
  webMenuLinkLabel: { flex: 1 },
  webLinkLabelSelected: { color: '#A84216' },
  masthead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 }, trailing: { marginLeft: 'auto' }, diamond: { width: 11, height: 11, borderColor: palette.accent, borderWidth: 2, transform: [{ rotate: '45deg' }], borderRadius: 2 },
  wordmark: { color: palette.ink, fontWeight: '900', fontSize: 13, letterSpacing: 1.3 }, wordmarkAccent: { color: palette.accent },
  eyebrow: { color: palette.muted, fontSize: 11, letterSpacing: 2.4, fontWeight: '800' }, intro: { gap: 6 }, title: { color: palette.ink, fontSize: 34, fontWeight: '800', letterSpacing: 0.2 }, subtitle: { color: palette.muted, fontSize: 15, lineHeight: 23, maxWidth: 480 },
  section: { gap: 12, width: '100%', minWidth: 0 }, sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 }, sectionMarker: { width: 3, height: 17, backgroundColor: palette.accent }, sectionTitle: { flexShrink: 1, color: palette.ink, fontSize: 23, lineHeight:28, fontWeight: '800', letterSpacing: 0.2 },
  panel: { borderColor: '#D1DEE6', borderWidth: 1, borderRadius: 8, backgroundColor: palette.panel, overflow: 'hidden',boxShadow:'0px 2px 6px rgba(8,46,75,0.04)' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 67 }, divider: { borderBottomWidth: 1, borderBottomColor: palette.cardLine }, iconTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EDF3F6', alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, minWidth: 0, gap: 5 }, rowTitle: { color: palette.cardInk, fontSize: 16, fontWeight: '700' }, rowDescription: { color: palette.cardMuted, fontSize: 13, lineHeight: 19 },
  button: { backgroundColor: palette.accent, minHeight: 52, padding: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, buttonText: { fontSize: 15, fontWeight: '800', color: palette.ink, textAlign: 'center' }, secondary: { backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line }, secondaryText: { color: palette.ink }, dim: { opacity: 0.65 },
  badge: { alignSelf: 'flex-start', backgroundColor: palette.badgeSurface, paddingVertical: 6, paddingHorizontal: 9, borderRadius: 2 }, badgeMuted: { backgroundColor: '#EAF0F5' }, badgeText: { color: '#9D3A10', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  message: { color: palette.ink, fontSize: 14, lineHeight: 21 }, error: { color: palette.error }, loading: { padding: 32 },
  back: { flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start', minHeight: 44 }, backText: { color: palette.ink, fontSize: 15 },
  body: { color: palette.cardMuted, fontSize: 15, lineHeight: 23 }, heading: { color: palette.cardInk, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  inset: { padding: 22, gap: 16 }, input: { backgroundColor: palette.raised, borderColor: palette.line, borderWidth: 1, color: palette.ink, fontSize: 16, padding: 16, borderRadius: 5, minHeight: 54 }, label: { color: palette.ink, fontSize: 13, lineHeight:18, fontWeight: '600' },
});


