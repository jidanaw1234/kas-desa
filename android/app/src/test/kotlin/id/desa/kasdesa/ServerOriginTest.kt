package id.desa.kasdesa

import org.junit.Assert.*
import org.junit.Test

class ServerOriginTest {
    @Test fun `allow https origin or exact USB loopback only`() {
        assertEquals("https://desa.example", serverOrigin("https://desa.example/"))
        assertEquals("http://localhost:3000", serverOrigin("http://localhost:3000"))
        for (invalid in listOf("http://desa.example", "https://user@desa.example", "https://desa.example/api", "https://desa.example?next=elsewhere")) {
            assertNull(serverOrigin(invalid))
        }
    }
}
