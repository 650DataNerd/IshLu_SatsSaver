"""
Build and sign 2-of-3 release transactions. Does NOT broadcast.
Signatures must follow the same pubkey order as the redeem script.
"""
from bitcoinutils.keys import P2wpkhAddress
from bitcoinutils.script import Script
from bitcoinutils.transactions import Transaction, TxInput, TxOutput, TxWitnessInput

DUST_SATS = 546


def build_redeem_script(pubkeys_hex: list) -> Script:
    pk = sorted(pubkeys_hex)  # same ordering as create_multisig_address
    return Script(['OP_2', pk[0], pk[1], pk[2], 'OP_3', 'OP_CHECKMULTISIG'])


def build_release_tx(utxos: list, dest_address: str, fee_sats: int) -> Transaction:
    """utxos: [{'txid','vout','value'}]. Sends everything minus fee to dest."""
    total = sum(u["value"] for u in utxos)
    out_amount = total - fee_sats
    if out_amount <= DUST_SATS:
        raise ValueError("Output below dust after fee")
    tx_in = [TxInput(u["txid"], u["vout"]) for u in utxos]
    dest = P2wpkhAddress(address=dest_address)
    tx_out = [TxOutput(out_amount, dest.to_script_pub_key())]
    return Transaction(tx_in, tx_out, has_segwit=True)


def sign_inputs(tx: Transaction, utxos: list, redeem: Script, privkey) -> list:
    """One signature per input from one key."""
    return [privkey.sign_segwit_input(tx, i, redeem, u["value"]) for i, u in enumerate(utxos)]


def finalize(tx: Transaction, redeem: Script, pubkeys_hex: list, sigs_by_pubkey: dict, n_inputs: int) -> str:
    """sigs_by_pubkey: {pubkey_hex: [sig per input]} for exactly 2 signers."""
    if len(sigs_by_pubkey) != 2:
        raise ValueError("Exactly 2 signers required")
    order = [p for p in sorted(pubkeys_hex) if p in sigs_by_pubkey]
    tx.witnesses = []  # finalize must be repeatable
    for i in range(n_inputs):
        stack = ["", sigs_by_pubkey[order[0]][i], sigs_by_pubkey[order[1]][i], redeem.to_hex()]
        tx.witnesses.append(TxWitnessInput(stack))
    return tx.serialize()
