use aiken/builtin.{serialise_data}
use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash, blake2b_256}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{PolicyId}
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}

const collateral = 25_000_000

const max_validity_window_ms = 180_000

const max_resolution_window_ms = 604_800_000

pub type State {
  Active
  ClaimOpen { claim_id: ByteArray, opened_at: Int, deadline: Int }
}

pub type Warranty {
  warranty_id: ByteArray,
  passport_id: ByteArray,
  seller: VerificationKeyHash,
  buyer: VerificationKeyHash,
  adjudicator: VerificationKeyHash,
  policy_hash: ByteArray,
  inspection_commitment: ByteArray,
  expiry: Int,
  resolution_window: Int,
  state: State,
}

pub type IssueOrBurn {
  Issue(OutputReference)
  Burn(ByteArray)
}

pub type Action {
  OpenClaim
  Approve(ByteArray)
  Reject(ByteArray)
  Refund
}

type Receipt {
  Paid(ByteArray, ByteArray, ByteArray)
  Refunded(ByteArray)
}

validator escrow {
  mint(redeemer: IssueOrBurn, policy: PolicyId, tx: Transaction) {
    let script_address = Address {
      payment_credential: Script(policy),
      stake_credential: None,
    }
    when redeemer is {
      Issue(seed) -> {
        let id = reference_id(seed)
        expect Some(seed_input) = list.find(
          tx.inputs,
          fn(input) { input.output_reference == seed },
        )
        expect [output] = list.filter(
          tx.outputs,
          fn(out) { assets.quantity_of(out.value, policy, id) != 0 },
        )
        expect InlineDatum(raw) = output.datum
        expect datum: Warranty = raw
        let until = bounded_until(tx)
        and {
          only_mint(tx, policy, id, 1),
          output.address == script_address,
          output.reference_script == None,
          exact_escrow(output, policy, id),
          seed_input.output.address.payment_credential == VerificationKey(
            datum.seller,
          ),
          signed(tx, datum.seller),
          datum.warranty_id == id,
          datum.state == Active,
          bytearray.length(datum.passport_id) == 36,
          bytearray.length(datum.seller) == 28,
          bytearray.length(datum.buyer) == 28,
          bytearray.length(datum.adjudicator) == 28,
          datum.seller != datum.buyer,
          datum.adjudicator != datum.seller,
          datum.adjudicator != datum.buyer,
          bytearray.length(datum.policy_hash) == 32,
          bytearray.length(datum.inspection_commitment) == 32,
          until <= datum.expiry,
          datum.resolution_window > 0,
          datum.resolution_window <= max_resolution_window_ms,
        }
      }
      Burn(id) -> and {
          only_mint(tx, policy, id, -1),
          list.any(
            tx.inputs,
            fn(input) {
              input.output.address == script_address && exact_escrow(
                input.output,
                policy,
                id,
              )
            },
          ),
        }
    }
  }

  spend(
    datum: Option<Warranty>,
    action: Action,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(warranty) = datum
    expect Some(Input { output: own, .. }) = list.find(
      tx.inputs,
      fn(input) { input.output_reference == own_ref },
    )
    expect Script(policy) = own.address.payment_credential
    expect exact_escrow(own, policy, warranty.warranty_id)
    when (warranty.state, action) is {
      (Active, OpenClaim) -> {
        let until = bounded_until(tx)
        and {
          signed(tx, warranty.buyer),
          until <= warranty.expiry,
          continues(
            tx,
            own,
            policy,
            warranty,
            ClaimOpen {
              claim_id: reference_id(own_ref),
              opened_at: until,
              deadline: until + warranty.resolution_window,
            },
          ),
        }
      }
      (ClaimOpen { claim_id, .. }, Approve(commitment)) -> and {
          signed(tx, warranty.adjudicator),
          bytearray.length(commitment) == 32,
          only_mint(tx, policy, warranty.warranty_id, -1),
          pays(
            tx,
            warranty.buyer,
            Paid(warranty.warranty_id, claim_id, commitment),
          ),
        }
      (ClaimOpen { .. }, Reject(commitment)) -> and {
          signed(tx, warranty.adjudicator),
          bytearray.length(commitment) == 32,
          continues(tx, own, policy, warranty, Active),
        }
      (Active, Refund) -> {
        expect Finite(from) = tx.validity_range.lower_bound.bound_type
        and {
          signed(tx, warranty.seller),
          from >= warranty.expiry,
          only_mint(tx, policy, warranty.warranty_id, -1),
          pays(tx, warranty.seller, Refunded(warranty.warranty_id)),
        }
      }
      _ -> False
    }
  }

  else(_) {
    fail
  }
}

fn reference_id(reference: OutputReference) -> ByteArray {
  blake2b_256(serialise_data(reference))
}

fn bounded_until(tx: Transaction) -> Int {
  expect Finite(from) = tx.validity_range.lower_bound.bound_type
  expect Finite(until) = tx.validity_range.upper_bound.bound_type
  expect until > from && until - from <= max_validity_window_ms
  until
}

fn signed(tx: Transaction, key: VerificationKeyHash) -> Bool {
  list.has(tx.extra_signatories, key)
}

fn only_mint(
  tx: Transaction,
  policy: PolicyId,
  id: ByteArray,
  quantity: Int,
) -> Bool {
  assets.tokens(tx.mint, policy) == dict.singleton(id, quantity)
}

fn exact_escrow(output: Output, policy: PolicyId, id: ByteArray) -> Bool {
  output.value == assets.add(assets.from_lovelace(collateral), policy, id, 1)
}

fn continues(
  tx: Transaction,
  own: Output,
  policy: PolicyId,
  warranty: Warranty,
  state: State,
) -> Bool {
  expect [next] = list.filter(
    tx.outputs,
    fn(out) { assets.quantity_of(out.value, policy, warranty.warranty_id) != 0 },
  )
  let expected: Data = Warranty { ..warranty, state }
  and {
    dict.is_empty(assets.tokens(tx.mint, policy)),
    next.address == own.address,
    next.value == own.value,
    next.reference_script == None,
    next.datum == InlineDatum(expected),
  }
}

fn pays(tx: Transaction, key: VerificationKeyHash, receipt: Receipt) -> Bool {
  let receipt_data: Data = receipt
  list.any(
    tx.outputs,
    fn(out) {
      and {
        out.address.payment_credential == VerificationKey(key),
        out.value == assets.from_lovelace(collateral),
        out.datum == InlineDatum(receipt_data),
      }
    },
  )
}
