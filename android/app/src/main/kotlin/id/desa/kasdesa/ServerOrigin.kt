package id.desa.kasdesa

import java.net.URI

fun serverOrigin(input: String): String? {
    val origin = input.trim().removeSuffix("/")
    if (origin == "http://localhost:3000") return origin
    val uri = runCatching { URI(origin) }.getOrNull() ?: return null
    return origin.takeIf {
        uri.scheme == "https" && uri.host != null && uri.rawUserInfo == null &&
            uri.rawPath.isEmpty() && uri.rawQuery == null && uri.rawFragment == null &&
            (uri.port == -1 || uri.port in 1..65535)
    }
}
