import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { OCR_PAGE_HTML, ocrBridge } from '../services/onDeviceOcr';

/**
 * Owns the hidden WebView that runs the on-device text reader. It mounts only
 * after the first photo is sent for reading and then stays, so the reader is
 * loaded once per app session.
 */
export default function OcrHost() {
  const [wanted, setWanted] = useState(false);
  const webRef = useRef(null);

  useEffect(() => ocrBridge.subscribe(setWanted), []);
  useEffect(() => () => ocrBridge.detach(), []);

  if (!wanted) return null;

  return (
    <View style={styles.host} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView
        ref={webRef}
        // An https origin lets the reader keep its downloaded files between sessions.
        source={{ html: OCR_PAGE_HTML, baseUrl: 'https://scango.local/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        incognito={false}
        onMessage={(event) => {
          const data = event.nativeEvent.data;
          if (data === '{"type":"ready"}') {
            ocrBridge.attach((message) => webRef.current?.postMessage(message));
          } else {
            ocrBridge.receive(data);
          }
        }}
        onError={() => ocrBridge.failAll()}
        onContentProcessDidTerminate={() => {
          // iOS can end the WebView under memory pressure; reload it for the next job.
          ocrBridge.detach();
          ocrBridge.failAll();
          webRef.current?.reload();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', width: 1, height: 1, opacity: 0, left: 0, top: 0 },
});
