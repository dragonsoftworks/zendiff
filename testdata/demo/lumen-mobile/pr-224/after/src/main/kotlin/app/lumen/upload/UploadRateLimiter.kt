package app.lumen.upload

import java.util.concurrent.ConcurrentHashMap

class UploadRateLimiter(private val perMinute: Int, private val burst: Int, private val clock: () -> Long) {
    private data class Bucket(var tokens: Double, var updated: Long)

    private val buckets = ConcurrentHashMap<String, Bucket>()

    fun tryAcquire(userId: String): Boolean {
        val now = clock()
        val bucket = buckets.computeIfAbsent(userId) { Bucket(burst.toDouble(), now) }
        synchronized(bucket) {
            val refill = (now - bucket.updated) / 60_000.0 * perMinute
            bucket.tokens = minOf(burst.toDouble(), bucket.tokens + refill)
            bucket.updated = now
            if (bucket.tokens < 1.0) return false
            bucket.tokens -= 1.0
            return true
        }
    }
}
