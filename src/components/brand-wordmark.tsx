import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export function BrandWordmark({ style, tagline = false }: { style?: StyleProp<ViewStyle>; tagline?: boolean }) {
  const source = require('@/assets/images/dugout-pilot-wordmark.jpeg');
  return <View style={style} accessible accessibilityLabel={tagline ? 'Dugout Pilot. Navigate your way through the game.' : 'Dugout Pilot'}>
    <View style={styles.row}>
      <View style={[styles.imageFrame, Platform.OS === 'web' && styles.webImageFrame]}>
        <Image source={source} contentFit="contain" accessible={false} style={styles.image} />
        <Text style={styles.mark} accessible={false}>™</Text>
      </View>
    </View>
    {tagline && <Text style={styles.tagline}>Navigate your way through the game™</Text>}
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', paddingRight: 12 },
  imageFrame: { width: '100%', aspectRatio: 1548 / 373 },
  webImageFrame: { maxWidth: 224 },
  image: { width: '100%', height: '100%' },
  // Anchor the mark to the artwork inside the proportionally sized image.
  mark: { position: 'absolute', left: '97%', top: '18%', fontSize: 12, lineHeight: 12, fontWeight: '800', color: '#082E4B' },
  tagline: { color: '#082E4B', textAlign: 'center', fontSize: 15, fontWeight: '700' },
});
