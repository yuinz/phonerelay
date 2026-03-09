import React, { useState } from 'react';
import {
  View, Text, Switch, StyleSheet,
  ActivityIndicator, Clipboard, TouchableOpacity
} from 'react-native';
import { startProxy, stopProxy } from './src/proxy/tunnel';

export default function App() {
  const [active, setActive] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleToggle = async (value: boolean) => {
    if (value) {
      setLoading(true);
      const sessionCode = await startProxy();
      setCode(sessionCode);
      setLoading(false);
      setActive(true);
    } else {
      stopProxy();
      setCode('');
      setActive(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>PhoneRelay Host</Text>
      <Text style={styles.subtitle}>
        {active ? '🟢 Tunnel Active' : '⚫ Inactive'}
      </Text>

      {loading && <ActivityIndicator size="large" color="#4CAF50" />}

      <Switch
        value={active}
        onValueChange={handleToggle}
        thumbColor={active ? '#4CAF50' : '#ccc'}
        trackColor={{ true: '#a5d6a7', false: '#eee' }}
        style={styles.toggle}
      />

      {active && code ? (
        <TouchableOpacity onPress={() => Clipboard.setString(code)}>
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Session Code (tap to copy)</Text>
            <Text style={styles.code}>{code}</Text>
          </View>
        </TouchableOpacity>
      ) : null}

      <Text style={styles.hint}>
        Share the session code with your friend in Nigeria.{'\n'}
        Code expires when you toggle OFF.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1a1a2e' },
  title:    { fontSize: 32, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  subtitle: { fontSize: 18, color: '#aaa', marginBottom: 32 },
  toggle:   { transform: [{ scaleX: 1.5 }, { scaleY: 1.5 }], marginBottom: 40 },
  codeBox:  { backgroundColor: '#16213e', borderRadius: 12, padding: 24, alignItems: 'center', marginBottom: 24 },
  codeLabel:{ color: '#aaa', fontSize: 12, marginBottom: 8 },
  code:     { fontSize: 48, fontWeight: 'bold', color: '#4CAF50', letterSpacing: 8 },
  hint:     { color: '#555', fontSize: 14, textAlign: 'center', paddingHorizontal: 32 },
});
