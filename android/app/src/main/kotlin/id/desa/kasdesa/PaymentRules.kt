package id.desa.kasdesa

fun canRequestPayment(currentUserId: Int, ownerId: Int?, status: String): Boolean =
  currentUserId == ownerId && status == "Belum bayar"
