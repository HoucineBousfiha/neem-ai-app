// AnimatedSplash.tsx — plays the bundled Neem splash video once, then fades into the app.
// Native splash (app.json, expo-splash-screen plugin) should be a plain #F5F3EC background so
// the handoff to frame 0 of the video (same cream, empty) is seamless.
// Verify prop/event names against the expo-video docs for your SDK before shipping.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync();

const SOURCE = require('../../assets/video/neem-splash.mp4');
const BG = '#F5F3EC';

export function AnimatedSplash({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  const [videoDone, setVideoDone] = useState(false);
  const [visible, setVisible] = useState(true);
  const opacity = useRef(new Animated.Value(1)).current;

  const player = useVideoPlayer(SOURCE, (p) => {
    p.muted = true;
    p.loop = false;
    p.play();
  });

  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => {
    if (status === 'error') setVideoDone(true); // never block launch on a playback failure
  }, [status]);

  useEffect(() => {
    const sub = player.addListener('playToEnd', () => setVideoDone(true));
    return () => sub.remove();
  }, [player]);

  // Leave once the video has finished AND the app (fonts, auth session, i18n) is ready.
  // The last frame holds still, so waiting on `ready` here looks intentional.
  useEffect(() => {
    if (!videoDone || !ready) return;
    Animated.timing(opacity, { toValue: 0, duration: 320, useNativeDriver: true }).start(() =>
      setVisible(false),
    );
  }, [videoDone, ready, opacity]);

  return (
    <>
      {children}
      {visible && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, { opacity }]}>
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
            allowsPictureInPicture={false}
            onFirstFrameRender={() => SplashScreen.hideAsync()}
          />
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({ root: { backgroundColor: BG } });
