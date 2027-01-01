package id.desa.kasdesa

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PaymentRulesTest {
  @Test fun `warga can only submit their own unpaid bill`() {
    assertTrue(canRequestPayment(7, 7, "Belum bayar"))
    assertFalse(canRequestPayment(7, 8, "Belum bayar"))
    assertFalse(canRequestPayment(7, 7, "Menunggu"))
    assertFalse(canRequestPayment(7, 7, "Lunas"))
  }
}
