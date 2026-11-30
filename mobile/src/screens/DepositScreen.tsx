import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  Alert, ActivityIndicator, ScrollView, Share, Clipboard
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { COLORS, SPACING, RADIUS } from '../constants/theme';
import { api } from '../services/api';

export const DepositScreen = ({ navigation }: any) => {
  const [amountSats, setAmountSats] = useState('100000');
  const [pubkey, setPubkey] = useState('');
  const [refund, setRefund] = useState('');
  const [address, setAddress] = useState('');
  const [network, setNetwork] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [credited, setCredited] = useState(false);

  useEffect(() => {
    const initKeys = async () => {
      try {
        const stored = await SecureStore.getItemAsync('btc_pubkey');
        if (stored) { setPubkey(stored); return; }
        const res = await api.post('/multisig/setup-keys');
        if (res.data.private_key) {
          await SecureStore.setItemAsync('btc_privkey', res.data.private_key);
        }
        await SecureStore.setItemAsync('btc_pubkey', res.data.public_key);
        setPubkey(res.data.public_key);
      } catch {
        Alert.alert('Error', 'Could not set up your Bitcoin keys. Try again.');
      }
    };
    initKeys();
  }, []);

  const handleCreate = async () => {
    const sats = parseInt(amountSats);
    if (!sats || sats < 100000) {
      Alert.alert('Minimum deposit is 100,000 sats');
      return;
    }
    if (!refund.trim()) {
      Alert.alert('Enter the Bitcoin address where your collateral should be returned');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/multisig/create-deposit-address', {
        collateral_sats: sats,
        user_pubkey: pubkey,
        refund_address: refund.trim(),
      });
      setAddress(res.data.multisig_address);
      setNetwork(res.data.network);
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.detail || 'Could not create address');
    } finally {
      setLoading(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      const res = await api.get(`/multisig/check-deposit/${address}?expected_sats=${parseInt(amountSats)}`);
      if (res.data.confirmed) {
        setCredited(true);
        Alert.alert('Bitcoin confirmed', res.data.message, [
          { text: 'Get a Loan', onPress: () => navigation.navigate('Loan') },
        ]);
      } else {
        Alert.alert('Not confirmed yet', 'Bitcoin takes about 10 minutes to confirm. Try again shortly.');
      }
    } catch {
      Alert.alert('Error', 'Could not check the deposit');
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.body}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>

          <Text style={styles.title}>Deposit Bitcoin</Text>
          <Text style={styles.sub}>
            Send Bitcoin on-chain to a secure 2-of-3 multisig address. It becomes your loan collateral.
          </Text>

          {network === 'testnet' && (
            <View style={styles.testnetBanner}>
              <Text style={styles.testnetText}>
                TESTNET MODE: coins have no value. Do not send real Bitcoin.
              </Text>
            </View>
          )}

          {!address ? (
            <>
              <View style={styles.card}>
                <Text style={styles.label}>AMOUNT TO DEPOSIT</Text>
                <View style={styles.inputRow}>
                  <Text style={styles.prefix}>₿</Text>
                  <TextInput
                    style={styles.input}
                    value={amountSats}
                    onChangeText={setAmountSats}
                    keyboardType="numeric"
                    placeholderTextColor={COLORS.text3}
                  />
                  <Text style={styles.suffix}>sats</Text>
                </View>
              </View>
              <View style={styles.card}>
                <Text style={styles.label}>REFUND ADDRESS (WHERE YOUR BITCOIN RETURNS)</Text>
                <TextInput
                  style={styles.refundInput}
                  value={refund}
                  onChangeText={setRefund}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="tb1q... (testnet)"
                  placeholderTextColor={COLORS.text3}
                />
                <Text style={styles.hint}>Cannot be changed after you send Bitcoin. Double-check it.</Text>
              </View>
              <TouchableOpacity
                style={[styles.btn, (!pubkey || loading) && { opacity: 0.5 }]}
                onPress={handleCreate}
                disabled={!pubkey || loading}
              >
                {loading
                  ? <ActivityIndicator color="#000" />
                  : <Text style={styles.btnText}>Get Deposit Address →</Text>}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.label}>SEND {parseInt(amountSats).toLocaleString()} SATS TO</Text>
                <Text style={styles.address}>{address}</Text>
              </View>
              <TouchableOpacity style={styles.btn} onPress={() => Share.share({ message: address })}>
                <Text style={styles.btnText}>Share Address</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => { Clipboard.setString(address); Alert.alert('Copied'); }}
              >
                <Text style={styles.secondaryText}>Copy Address</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: COLORS.green }]}
                onPress={handleCheck}
                disabled={checking || credited}
              >
                {checking
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={[styles.btnText, { color: '#fff' }]}>
                      {credited ? 'Deposit Confirmed' : 'Check Deposit'}
                    </Text>}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  body: { padding: SPACING.lg, paddingBottom: 60 },
  back: { marginBottom: SPACING.lg },
  backText: { color: COLORS.text3, fontSize: 14 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  sub: { fontSize: 13, color: COLORS.text2, lineHeight: 20, marginBottom: SPACING.lg },
  testnetBanner: { backgroundColor: 'rgba(200,146,42,0.12)', borderWidth: 1, borderColor: COLORS.orange, borderRadius: RADIUS.lg, padding: 12, marginBottom: SPACING.md },
  testnetText: { fontSize: 12, color: COLORS.orangeLight, fontWeight: '600' },
  card: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.xl, padding: SPACING.md, marginBottom: SPACING.md },
  label: { fontSize: 9, color: COLORS.text3, letterSpacing: 2, marginBottom: SPACING.sm },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.bg3, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, overflow: 'hidden' },
  prefix: { fontSize: 18, color: COLORS.orange, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 22, fontWeight: '700', color: COLORS.text, padding: 12 },
  suffix: { fontSize: 11, color: COLORS.text3, paddingHorizontal: 12 },
  address: { fontSize: 13, color: COLORS.text, fontFamily: 'Courier', lineHeight: 20 },
  refundInput: { backgroundColor: COLORS.bg3, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: 12, color: COLORS.text, fontSize: 13 },
  hint: { fontSize: 11, color: COLORS.text3, marginTop: 8 },
  btn: { backgroundColor: COLORS.orange, borderRadius: RADIUS.lg, padding: 16, alignItems: 'center', marginBottom: 10 },
  btnText: { color: '#000', fontWeight: '800', fontSize: 15 },
  secondaryBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: 14, alignItems: 'center', marginBottom: 10 },
  secondaryText: { color: COLORS.text, fontSize: 13 },
});
