import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export function BrandWordmark({ style, tagline = false }: { style?: StyleProp<ViewStyle>; tagline?: boolean }) {
  return <View style={style} accessible accessibilityLabel={tagline ? 'Dugout Pilot. Navigate your way through the game.' : 'Dugout Pilot'}>
    <View style={styles.row}>
      <Image source={require('@/assets/images/dugout-pilot-wordmark.jpeg')} contentFit="contain" accessible={false} style={styles.image} />
      <Text style={styles.mark} accessible={false}>™</Text>
    </View>
    {tagline && <Text style={styles.tagline}>Navigate your way through the game™</Text>}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  image: { flex: 1, aspectRatio: 1548 / 373 },
  mark: { fontSize: 12, fontWeight: '800', color: '#082E4B', paddingBottom: 10 },
  tagline: { color: '#082E4B', textAlign: 'center', fontSize: 15, fontWeight: '700' },
});
