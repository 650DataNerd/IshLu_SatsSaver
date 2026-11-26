import secrets
from bitcoinutils.setup import setup
from bitcoinutils.keys import PrivateKey
setup('testnet')
from services.multisig_release import *

def k():
    return PrivateKey(secret_exponent=int.from_bytes(secrets.token_bytes(32), 'big'))

user, hot, cold, d = k(), k(), k(), k()
pubs = [x.get_public_key().to_hex() for x in (user, hot, cold)]
redeem = build_redeem_script(pubs)
utxos = [{"txid": "aa" * 32, "vout": 0, "value": 100000}]
dest = d.get_public_key().get_segwit_address().to_string()

def fresh():
    return build_release_tx(utxos, dest, 500)

def expect_error(fn, name):
    try:
        fn()
    except Exception:
        print("PASS:", name)
        return
    raise AssertionError("FAIL: " + name)

# 1. Fewer or more than 2 signers must be rejected
tx = fresh()
one = {pubs[0]: sign_inputs(tx, utxos, redeem, user)}
expect_error(lambda: finalize(tx, redeem, pubs, one, 1), "1 signer rejected")
tx = fresh()
three = {p: sign_inputs(tx, utxos, redeem, key) for p, key in zip(pubs, (user, hot, cold))}
expect_error(lambda: finalize(tx, redeem, pubs, three, 1), "3 signers rejected")

# 2. Output at or below dust must be rejected
expect_error(lambda: build_release_tx([{"txid": "bb" * 32, "vout": 0, "value": 900}], dest, 500), "dust rejected")

# 3. Redeem script must not depend on input key order
assert build_redeem_script(pubs).to_hex() == build_redeem_script(list(reversed(pubs))).to_hex()
print("PASS: redeem script is order-independent")

# 4. finalize is repeatable (the bug fixed above)
tx = fresh()
s2 = {pubs[0]: sign_inputs(tx, utxos, redeem, user), pubs[1]: sign_inputs(tx, utxos, redeem, hot)}
a = finalize(tx, redeem, pubs, s2, 1)
b = finalize(tx, redeem, pubs, s2, 1)
assert a == b
print("PASS: finalize is repeatable")

# 5. Different signer pairs: same txid, different witness
tx = fresh()
liq = {pubs[1]: sign_inputs(tx, utxos, redeem, hot), pubs[2]: sign_inputs(tx, utxos, redeem, cold)}
c = finalize(tx, redeem, pubs, liq, 1)
assert c != a
print("PASS: repayment and liquidation produce different witnesses")
print("ALL TESTS PASSED")
