//! Launch token generation for authenticating requests to the local backend.

/// 32 random bytes, hex: the only key to the local API.
pub(crate) fn launch_token() -> Result<String, getrandom::Error> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes)?;
    Ok(hex::encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launch_token_is_64_hex_chars_and_differs_across_calls() {
        let first = launch_token().expect("token generation should succeed");
        let second = launch_token().expect("token generation should succeed");

        assert_eq!(first.len(), 64);
        assert_eq!(second.len(), 64);
        assert!(first.bytes().all(|b| b.is_ascii_hexdigit()));
        assert!(second.bytes().all(|b| b.is_ascii_hexdigit()));
        assert_ne!(first, second);
    }
}
