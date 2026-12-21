package app.lumen.push

class PushTokenRepository(private val api: LumenApi) {
    suspend fun register(token: String) {
        api.registerPushToken(token)
    }
}
