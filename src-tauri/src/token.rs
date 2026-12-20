//! Launch token generation for authenticating requests to the local backend.

/// 32 random bytes, hex: the only key to the local API.
pub(crate) fn launch_token() -> Result<String, getrandom::Error> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes)?;
    Ok(hex::encode(bytes))
}
