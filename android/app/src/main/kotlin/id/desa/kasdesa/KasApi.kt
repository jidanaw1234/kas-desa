package id.desa.kasdesa

import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** Debug backend is reached through adb reverse, not an unencrypted LAN connection. */
class KasApi(private val origin: String) {
  private var session: String? = null

  suspend fun login(username: String, password: String): JSONObject =
    call("auth/login", JSONObject().put("username", username).put("password", password))

  suspend fun state(): JSONObject = call("state")
  suspend fun logout() {
    try { call("auth/logout", JSONObject()) } finally { session = null }
  }

  suspend fun post(path: String, body: JSONObject): JSONObject = call(path, body)

  private suspend fun call(path: String, body: JSONObject? = null): JSONObject =
    withContext(Dispatchers.IO) {
      val connection = (URL("$origin/api/$path").openConnection() as HttpURLConnection).apply {
        connectTimeout = 10000
        readTimeout = 15000
        instanceFollowRedirects = false
        setRequestProperty("Accept", "application/json")
        session?.let { setRequestProperty("Cookie", it) }
        if (body != null) {
          requestMethod = "POST"
          setRequestProperty("Content-Type", "application/json")
          setRequestProperty("Origin", origin)
          doOutput = true
        }
      }
      try {
        if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
        val json = try { JSONObject(response) } catch (_: Exception) { JSONObject() }
        if (status == 401) session = null
        if (status !in 200..299) throw ApiException(status, json.optString("error", "Permintaan gagal ($status)."))
        if (path == "auth/login") {
          val cookie = connection.getHeaderField("Set-Cookie")?.substringBefore(";")
          if (cookie == null || !cookie.startsWith("kas_session=")) throw ApiException(0, "Sesi tidak diterima server.")
          session = cookie
        }
        json
      } finally {
        connection.disconnect()
      }
    }
}

class ApiException(val status: Int, message: String) : Exception(message)
