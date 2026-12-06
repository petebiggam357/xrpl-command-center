use crate::xrpl_crypto::encode_classic_address;
use ed25519_dalek::{Signer, SigningKey, Verifier};
use rand_core::{OsRng, RngCore};
use ripemd::Ripemd160;
use serde::Serialize;
use sha2::{Digest, Sha256, Sha512};
use std::time::Instant;
use zeroize::Zeroizing;

/// Exact NIST FIPS 204 ML-DSA-44 (Dilithium2 / XRPL XLS-295) byte sizes.
pub const ML_DSA_44_PUBKEY_BYTES: usize = 1312;
pub const ML_DSA_44_SECRET_KEY_BYTES: usize = 2560;
pub const ML_DSA_44_SIG_BYTES: usize = 2420;

/// XRPL classical Ed25519 sizes (33B = 0xED prefix + 32B pubkey, 64B signature).
pub const ED25519_PUBKEY_BYTES: usize = 33;
pub const ED25519_SIG_BYTES: usize = 64;

/// Representative unsigned XRPL Payment canonical binary body (~110 bytes).
pub const BASE_TX_BODY_BYTES: usize = 110;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ed25519Metrics {
    pub public_key_bytes: usize,
    pub signature_bytes: usize,
    pub tx_envelope_bytes: usize,
    pub avg_keygen_us: f64,
    pub avg_sign_us: f64,
    pub avg_verify_us: f64,
    pub sample_public_key_hex: String,
    pub sample_address: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MlDsa44Metrics {
    pub security_level: String,
    pub public_key_bytes: usize,
    pub secret_key_bytes: usize,
    pub signature_bytes: usize,
    pub tx_envelope_bytes: usize,
    pub estimated_keygen_us: f64,
    pub estimated_sign_us: f64,
    pub estimated_verify_us: f64,
    pub simulated_digest_hex: String,
    pub simulated_account_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PqcComparisonMetrics {
    pub public_key_size_ratio: f64,
    pub signature_size_ratio: f64,
    pub tx_envelope_overhead_bytes: usize,
    pub tx_envelope_size_ratio: f64,
    #[serde(rename = "maxTxPer1MbLedgerEd25519")]
    pub max_tx_per_1mb_ledger_ed25519: usize,
    #[serde(rename = "maxTxPer1MbLedgerMlDsa44")]
    pub max_tx_per_1mb_ledger_ml_dsa44: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PqcBenchmarkOutput {
    pub ok: bool,
    pub engine: String,
    pub mode: String,
    pub spec_reference: String,
    pub iterations: usize,
    pub payload_bytes: usize,
    pub ed25519: Ed25519Metrics,
    pub ml_dsa44: MlDsa44Metrics,
    pub comparison: PqcComparisonMetrics,
    pub note: String,
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn expand_sha512_stream(seed: &[u8], domain: &[u8], out_len: usize) -> Vec<u8> {
    let mut out = Vec::with_capacity(out_len);
    let mut counter: u32 = 0;
    while out.len() < out_len {
        let mut h = Sha512::new();
        h.update(domain);
        h.update(seed);
        h.update(counter.to_be_bytes());
        let block = h.finalize();
        let take = (out_len - out.len()).min(block.len());
        out.extend_from_slice(&block[..take]);
        counter = counter.wrapping_add(1);
    }
    out
}

fn account_id_from_bytes(pubkey: &[u8]) -> [u8; 20] {
    let sha = Sha256::digest(pubkey);
    let ripe = Ripemd160::digest(sha);
    let mut out = [0u8; 20];
    out.copy_from_slice(&ripe);
    out
}

/// Runs a live Ed25519 cryptographic benchmark (native `ed25519-dalek`) alongside an honest
/// simulated NIST FIPS 204 ML-DSA-44 (XRPL XLS-295) key/signature sizing & SHA-512 workload model.
pub fn run_pqc_benchmark(raw_iterations: usize) -> PqcBenchmarkOutput {
    let iterations = raw_iterations.clamp(1, 50);

    // Canonical STX\0-prefixed XRPL-like 110-byte payload
    let mut payload = vec![0u8; BASE_TX_BODY_BYTES];
    payload[0..4].copy_from_slice(&[0x53, 0x54, 0x58, 0x00]);
    OsRng.fill_bytes(&mut payload[4..]);

    // 1) Native Ed25519 benchmark (keygen + sign + strict verify)
    let mut ed_keygen_ns: u128 = 0;
    let mut ed_sign_ns: u128 = 0;
    let mut ed_verify_ns: u128 = 0;
    let mut sample_ed_pub_hex = String::new();
    let mut sample_ed_address = String::new();

    for i in 0..iterations {
        let mut secret = Zeroizing::new([0u8; 32]);
        OsRng.fill_bytes(&mut *secret);

        let t0 = Instant::now();
        let sk = SigningKey::from_bytes(&*secret);
        let vk = sk.verifying_key();
        ed_keygen_ns += t0.elapsed().as_nanos();

        let t1 = Instant::now();
        let sig = sk.sign(&payload);
        ed_sign_ns += t1.elapsed().as_nanos();

        let t2 = Instant::now();
        let verified = vk.verify(&payload, &sig).is_ok();
        ed_verify_ns += t2.elapsed().as_nanos();
        debug_assert!(verified);

        if i == 0 {
            let mut pubkey_33 = [0u8; 33];
            pubkey_33[0] = 0xED;
            pubkey_33[1..33].copy_from_slice(vk.as_bytes());
            sample_ed_pub_hex = hex::encode_upper(pubkey_33);
            let acct_id = account_id_from_bytes(&pubkey_33);
            sample_ed_address = encode_classic_address(&acct_id);
        }
    }

    // 2) Simulated FIPS 204 ML-DSA-44 (XLS-295) exact-size envelope & SHA-512 expansion proxy
    let mut pq_keygen_ns: u128 = 0;
    let mut pq_sign_ns: u128 = 0;
    let mut pq_verify_ns: u128 = 0;
    let mut sim_digest_hex = String::new();
    let mut sim_account_id = String::new();

    for i in 0..iterations {
        let mut seed = Zeroizing::new([0u8; 32]);
        OsRng.fill_bytes(&mut *seed);

        let t0 = Instant::now();
        let pk_sim = expand_sha512_stream(&*seed, b"XLS-295-ML-DSA-44-PK-SIM", ML_DSA_44_PUBKEY_BYTES);
        let _sk_sim = Zeroizing::new(expand_sha512_stream(
            &*seed,
            b"XLS-295-ML-DSA-44-SK-SIM",
            ML_DSA_44_SECRET_KEY_BYTES,
        ));
        pq_keygen_ns += t0.elapsed().as_nanos();

        let t1 = Instant::now();
        let mut sign_input = Vec::with_capacity(32 + payload.len());
        sign_input.extend_from_slice(&*seed);
        sign_input.extend_from_slice(&payload);
        let sig_sim = expand_sha512_stream(&sign_input, b"XLS-295-ML-DSA-44-SIG-SIM", ML_DSA_44_SIG_BYTES);
        pq_sign_ns += t1.elapsed().as_nanos();

        let t2 = Instant::now();
        let mut vh = Sha512::new();
        vh.update(&pk_sim);
        vh.update(&payload);
        vh.update(&sig_sim);
        let digest = vh.finalize();
        pq_verify_ns += t2.elapsed().as_nanos();

        if i == 0 {
            sim_digest_hex = hex::encode_upper(&digest[..32]);
            let acct_id = account_id_from_bytes(&pk_sim);
            sim_account_id = encode_classic_address(&acct_id);
        }
    }

    let iters_f = iterations as f64;
    let ed_tx_bytes = BASE_TX_BODY_BYTES + ED25519_PUBKEY_BYTES + ED25519_SIG_BYTES;
    let pq_tx_bytes = BASE_TX_BODY_BYTES + ML_DSA_44_PUBKEY_BYTES + ML_DSA_44_SIG_BYTES;

    PqcBenchmarkOutput {
        ok: true,
        engine: "rust-sidecar".to_string(),
        mode: "simulated-fips204".to_string(),
        spec_reference: "NIST FIPS 204 ML-DSA-44 (Dilithium2) / XRPL XLS-295".to_string(),
        iterations,
        payload_bytes: BASE_TX_BODY_BYTES,
        ed25519: Ed25519Metrics {
            public_key_bytes: ED25519_PUBKEY_BYTES,
            signature_bytes: ED25519_SIG_BYTES,
            tx_envelope_bytes: ed_tx_bytes,
            avg_keygen_us: round2((ed_keygen_ns as f64 / iters_f) / 1_000.0),
            avg_sign_us: round2((ed_sign_ns as f64 / iters_f) / 1_000.0),
            avg_verify_us: round2((ed_verify_ns as f64 / iters_f) / 1_000.0),
            sample_public_key_hex: sample_ed_pub_hex,
            sample_address: sample_ed_address,
        },
        ml_dsa44: MlDsa44Metrics {
            security_level: "NIST Category 2 (128-bit quantum security)".to_string(),
            public_key_bytes: ML_DSA_44_PUBKEY_BYTES,
            secret_key_bytes: ML_DSA_44_SECRET_KEY_BYTES,
            signature_bytes: ML_DSA_44_SIG_BYTES,
            tx_envelope_bytes: pq_tx_bytes,
            estimated_keygen_us: round2((pq_keygen_ns as f64 / iters_f) / 1_000.0),
            estimated_sign_us: round2((pq_sign_ns as f64 / iters_f) / 1_000.0),
            estimated_verify_us: round2((pq_verify_ns as f64 / iters_f) / 1_000.0),
            simulated_digest_hex: sim_digest_hex,
            simulated_account_id: sim_account_id,
        },
        comparison: PqcComparisonMetrics {
            public_key_size_ratio: round2(ML_DSA_44_PUBKEY_BYTES as f64 / ED25519_PUBKEY_BYTES as f64),
            signature_size_ratio: round2(ML_DSA_44_SIG_BYTES as f64 / ED25519_SIG_BYTES as f64),
            tx_envelope_overhead_bytes: pq_tx_bytes - ed_tx_bytes,
            tx_envelope_size_ratio: round2(pq_tx_bytes as f64 / ed_tx_bytes as f64),
            max_tx_per_1mb_ledger_ed25519: 1_048_576 / ed_tx_bytes,
            max_tx_per_1mb_ledger_ml_dsa44: 1_048_576 / pq_tx_bytes,
        },
        note: "Simulated FIPS 204 ML-DSA-44 sizing & SHA-512 expansion model (offline Rust build; no external lattice crate). Ed25519 timings are native ed25519-dalek; ML-DSA-44 byte sizes (1312B pk / 2560B sk / 2420B sig) match NIST FIPS 204 / XRPL XLS-295 exactly.".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pqc_benchmark_reports_exact_fips204_sizes_and_valid_addresses() {
        let out = run_pqc_benchmark(4);
        assert!(out.ok);
        assert_eq!(out.engine, "rust-sidecar");
        assert_eq!(out.mode, "simulated-fips204");
        assert_eq!(out.iterations, 4);
        assert_eq!(out.ed25519.public_key_bytes, 33);
        assert_eq!(out.ed25519.signature_bytes, 64);
        assert!(out.ed25519.sample_address.starts_with('r'));
        assert!(out.ed25519.sample_public_key_hex.starts_with("ED"));

        assert_eq!(out.ml_dsa44.public_key_bytes, 1312);
        assert_eq!(out.ml_dsa44.secret_key_bytes, 2560);
        assert_eq!(out.ml_dsa44.signature_bytes, 2420);
        assert!(out.ml_dsa44.simulated_account_id.starts_with('r'));
        assert_eq!(out.ml_dsa44.simulated_digest_hex.len(), 64);
        assert_eq!(out.comparison.tx_envelope_overhead_bytes, 3635);
    }
}
