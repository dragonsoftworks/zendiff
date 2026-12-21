package app.lumen.push

import kotlinx.coroutines.delay

class PushTokenRepository(private val api: LumenApi, private val store: TokenStore) {
    suspend fun register(token: String) {
        if (store.lastRegistered() == token) return
        repeat(3) { attempt ->
            runCatching { api.registerPushToken(token) }
                .onSuccess { store.save(token); return }
                .onFailure { delay(500L shl attempt) }
        }
    }
}
