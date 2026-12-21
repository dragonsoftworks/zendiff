package app.lumen.health

import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController

@RestController
class HealthController(private val database: DatabaseProbe) {
    @GetMapping("/healthz")
    fun live() = mapOf("status" to "up")

    @GetMapping("/readyz")
    fun ready() = if (database.ping()) mapOf("status" to "ready") else throw ServiceUnavailable()
}
