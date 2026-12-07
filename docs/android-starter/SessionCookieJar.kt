package com.examprep.android.data.remote

import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl

/** Memory-only cookies. Recreate process -> sign in again. Never log or persist these as plain text. */
class SessionCookieJar(private val origin: HttpUrl) : CookieJar {
    private val stored = mutableListOf<Cookie>()

    private fun sameOrigin(url: HttpUrl): Boolean =
        url.scheme == origin.scheme && url.host == origin.host && url.port == origin.port

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (!sameOrigin(url)) return
        val now = System.currentTimeMillis()
        cookies.filter { it.name == "examprep_session" }.forEach { incoming ->
            stored.removeAll {
                it.name == incoming.name && it.domain == incoming.domain && it.path == incoming.path
            }
            // A Set-Cookie deletion must remove the earlier session rather than retaining it.
            if (incoming.expiresAt > now && incoming.matches(url)) stored.add(incoming)
        }
        stored.removeAll { it.expiresAt <= now }
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        stored.removeAll { it.expiresAt <= System.currentTimeMillis() }
        return if (sameOrigin(url)) stored.filter { it.matches(url) } else emptyList()
    }

    @Synchronized
    fun clear() = stored.clear()
}
