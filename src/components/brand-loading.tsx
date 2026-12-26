import { BrandWordmark } from './brand-wordmark';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { launchLogoWidth } from '@/lib/launch-layout';

export function BrandLoading() {
  const {width,height}=useWindowDimensions();
  if (Platform.OS === 'web') return null;
  const logoWidth=launchLogoWidth(width,height,Platform.OS==='ios'&&Platform.isPad);
  return <View accessibilityLabel="Loading Dugout Pilot" accessibilityRole="progressbar" style={styles.screen}>
    <BrandWordmark style={{width:logoWidth,maxWidth:'100%'}} tagline />
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
});
