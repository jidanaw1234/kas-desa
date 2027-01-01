package id.desa.kasdesa

import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import java.text.NumberFormat
import java.util.Locale
import kotlinx.coroutines.launch
import org.json.JSONObject

private val Green = Color(0xFF187653)
private fun money(value: Long): String = NumberFormat.getCurrencyInstance(Locale("id", "ID")).apply {
  maximumFractionDigits = 0
  minimumFractionDigits = 0
}.format(value)
private fun JSONObject.items(key: String): List<JSONObject> {
  val array = optJSONArray(key) ?: return emptyList()
  return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

@Composable
fun KasScreen() {
  val context = LocalContext.current
  val settings = remember { context.getSharedPreferences("connection", 0) }
  var origin by remember { mutableStateOf(settings.getString("origin", null) ?: "http://localhost:3000") }
  var serverField by remember { mutableStateOf(origin) }
  var editServer by remember { mutableStateOf(false) }
  val api = remember(origin) { KasApi(origin) }
  val scope = rememberCoroutineScope()
  var data by remember { mutableStateOf<JSONObject?>(null) }
  var username by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var reveal by remember { mutableStateOf(false) }
  var error by remember { mutableStateOf("") }
  var busy by remember { mutableStateOf(false) }
  var page by remember { mutableStateOf("Beranda") }
  var confirm by remember { mutableStateOf<JSONObject?>(null) }
  var refreshWarning by remember { mutableStateOf("") }
  fun run(action: suspend () -> Unit) {
    if (busy) return
    busy = true
    error = ""
    scope.launch {
      try { action() }
      catch (e: Exception) {
        if (e is ApiException && e.status == 401) data = null
        error = when (e) {
          is ApiException -> e.message ?: "Permintaan gagal."
          else -> "Tidak dapat menghubungi server. Periksa koneksi dan alamat server KasDesa."
        }
      } finally { busy = false }
    }
  }
  suspend fun reload() { data = api.state(); refreshWarning = "" }
  suspend fun mutate(path: String, body: JSONObject) {
    api.post(path, body)
    try { reload() } catch (_: Exception) {
      refreshWarning = "Perubahan dikirim, tetapi data belum diperbarui. Tekan Perbarui sebelum mengulang."
    }
  }

  Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF6F9F6)) {
    if (data == null) {
      Column(
        modifier = Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(20.dp)
      ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
          Box(Modifier.size(42.dp).background(Green, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) {
            Text("K", color = Color.White, fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)
          }
          Text("KasDesa", color = Color(0xFF123E32), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(28.dp))
        Surface(color = Color.White, shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
          Column(Modifier.padding(20.dp)) {
        Text("AKSES WARGA & BENDAHARA", color = Green, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text("Masuk ke KasDesa", color = Color(0xFF172F28), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text("Lihat tagihan dan pantau kas desa Anda.", color = Color(0xFF53665D), style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(24.dp))
        val fieldColors = OutlinedTextFieldDefaults.colors(
          unfocusedBorderColor = Color(0xFF83968B), focusedBorderColor = Green,
          unfocusedLabelColor = Color(0xFF455B50), focusedLabelColor = Green,
          focusedTextColor = Color(0xFF172F28), unfocusedTextColor = Color(0xFF172F28)
        )
        OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Nama pengguna") },
          shape = RoundedCornerShape(10.dp), colors = fieldColors, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Kata sandi") },
          shape = RoundedCornerShape(10.dp), colors = fieldColors, modifier = Modifier.fillMaxWidth(), singleLine = true,
          keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
          visualTransformation = if (reveal) VisualTransformation.None else PasswordVisualTransformation(),
          trailingIcon = { TextButton(onClick = { reveal = !reveal }) { Text(if (reveal) "Tutup" else "Lihat") } })
        if (error.isNotEmpty()) ErrorText(error)
        Spacer(Modifier.height(20.dp))
        Button(
          onClick = {
            if (username.isBlank() || password.isBlank()) error = "Isi nama pengguna dan kata sandi."
            else run { api.login(username.trim(), password); password = ""; reveal = false; reload() }
          },
          enabled = !busy, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
          colors = ButtonDefaults.buttonColors(containerColor = Green)
        ) { Text(if (busy) "Memproses..." else "Masuk") }
          }
        }
        Spacer(Modifier.height(18.dp))
        TextButton(modifier = Modifier.align(Alignment.CenterHorizontally), enabled = !busy,
          onClick = { serverField = origin; editServer = true }) {
          Text(if (origin == "http://localhost:3000") "Server: uji lokal USB · Ubah" else "Server: $origin · Ubah")
        }
        if (editServer) {
          val valid = serverOrigin(serverField)
          AlertDialog(onDismissRequest = { editServer = false }, title = { Text("Server KasDesa") },
            text = { Column {
              Text("Gunakan alamat HTTPS resmi dari bendahara. Untuk uji USB, gunakan http://localhost:3000.")
              OutlinedTextField(value = serverField, onValueChange = { serverField = it }, singleLine = true, label = { Text("Alamat server") })
            } },
            confirmButton = { TextButton(enabled = valid != null, onClick = {
              if (valid != null) {
                origin = valid; settings.edit().putString("origin", valid).apply()
                password = ""; error = ""; editServer = false
              }
            }) { Text("Simpan") } },
            dismissButton = { TextButton(onClick = { editServer = false }) { Text("Batal") } })
        }
      }
    } else {
      val current = data!!
      androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
        run { reload() }
      }
      val user = current.getJSONObject("user")
      val rows = current.items("rows").asReversed()
      val isTreasurer = user.optString("role") == "Bendahara"
      val tabs = if (isTreasurer) listOf("Beranda", "Transaksi", "Tagihan", "Audit") else listOf("Beranda", "Transaksi", "Tagihan")
      Column(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
        Row(modifier = Modifier.fillMaxWidth().background(Color.White).padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
          Column(Modifier.weight(1f)) {
            Text("kasdesa.", color = Green, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge)
            Text("${user.optString("name")} · ${user.optString("role")}", style = MaterialTheme.typography.bodySmall)
          }
          TextButton(onClick = { run { try { api.logout() } finally { data = null; password = ""; page = "Beranda" } } }, enabled = !busy) { Text("Keluar") }
        }
        if (error.isNotEmpty()) ErrorText(error)
        if (refreshWarning.isNotEmpty()) ErrorText(refreshWarning)
        if (busy) LinearProgressIndicator(modifier = Modifier.fillMaxWidth(), color = Green)
        when (page) {
          "Beranda" -> Column(modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp)) {
            Text("Ringkasan kas desa", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text("Keuangan terbuka untuk warga terdaftar.", color = Color.DarkGray)
            Spacer(Modifier.height(20.dp))
            val totals = current.optJSONObject("totals") ?: JSONObject()
            VillageHeader("Saldo kas · seluruh periode", money(totals.optLong("balance")))
            Spacer(Modifier.height(12.dp))
            SummaryLine("Pemasukan", money(totals.optLong("income")))
            SummaryLine("Pengeluaran", money(totals.optLong("expense")))
            Spacer(Modifier.height(20.dp))
            Text("Transaksi terbaru", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (rows.isEmpty()) Text("Belum ada transaksi.", modifier = Modifier.padding(vertical = 16.dp))
            rows.take(5).forEach { TransactionCard(it) }
            OutlinedButton(onClick = { run { reload() } }, enabled = !busy, modifier = Modifier.fillMaxWidth()) { Text("Perbarui data") }
          }
          "Transaksi" -> TransactionList(rows, Modifier.weight(1f))
          "Tagihan" -> {
            val bills = rows.filter { !it.isNull("userId") && it.optString("status") != "Dibatalkan" }
            LazyColumn(modifier = Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
              item { Text(if (isTreasurer) "Tagihan warga" else "Tagihan saya", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
              val visible = if (isTreasurer) bills else bills.filter { it.optInt("userId") == user.optInt("id") }
              if (visible.isEmpty()) item { Text("Belum ada tagihan.") }
              items(visible, key = { it.optInt("id") }) { row ->
                Card(modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                  Column(Modifier.padding(16.dp)) {
                    Text(row.optString("category"), fontWeight = FontWeight.Bold)
                    Text("${row.optString("name")} · ${row.optString("period")}")
                    Text("${money(row.optLong("amount"))} · ${row.optString("status")}")
                    if (!isTreasurer && canRequestPayment(user.optInt("id"), row.optInt("userId"), row.optString("status"))) {
                      TextButton(enabled = !busy && refreshWarning.isEmpty(), onClick = { run { mutate("payments", JSONObject().put("id", row.optInt("id")).put("method", "Bendahara")) } }) { Text("Ajukan bayar ke bendahara") }
                    }
                    val onlinePending = row.optString("method") == "Midtrans" && row.optString("status") == "Menunggu"
                    if (!isTreasurer && current.optBoolean("onlinePayments") && (onlinePending || row.optString("status") == "Belum bayar")) {
                      TextButton(enabled = !busy && refreshWarning.isEmpty(), onClick = { run {
                        val result = api.post("payments/checkout", JSONObject().put("id", row.getInt("id")))
                        if (result.optBoolean("refresh")) { reload(); return@run }
                        val uri = android.net.Uri.parse(result.getString("url"))
                        require(uri.scheme == "https" && uri.host in setOf("app.midtrans.com", "app.sandbox.midtrans.com") && uri.userInfo == null && uri.port == -1)
                        context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri))
                      } }) { Text(if (onlinePending) "Lanjutkan pembayaran" else "Bayar online") }
                    }
                    if (isTreasurer && row.optString("method") != "Midtrans" && row.optString("status") in listOf("Menunggu", "Belum bayar")) {
                      TextButton(enabled = !busy && refreshWarning.isEmpty(), onClick = { confirm = row }) { Text("Konfirmasi penerimaan") }
                    }
                  }
                }
              }
              if (!current.optBoolean("onlinePayments")) item { Text("Pembayaran online tidak aktif.", style = MaterialTheme.typography.bodySmall) }
            }
          }
          "Audit" -> {
            val events = current.items("audit")
            LazyColumn(modifier = Modifier.weight(1f), contentPadding = PaddingValues(16.dp)) {
              item { Text("Riwayat audit", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
              if (events.isEmpty()) item { Text("Belum ada riwayat.") }
              items(events, key = { it.optInt("id") }) { event ->
                Card(modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                  Column(Modifier.padding(14.dp)) {
                    Text(event.optString("action"), fontWeight = FontWeight.SemiBold)
                    Text("${event.optString("actor")} · ${event.optString("createdAt")}", style = MaterialTheme.typography.bodySmall)
                    Text(event.optString("details"), style = MaterialTheme.typography.bodySmall)
                  }
                }
              }
            }
          }
        }
        NavigationBar(containerColor = Color.White, windowInsets = WindowInsets(0, 0, 0, 0)) {
          tabs.forEachIndexed { index, tab ->
            NavigationBarItem(selected = page == tab, onClick = { page = tab },
              icon = { Text(listOf("⌂", "⇄", "▤", "◷")[index], fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge) },
              label = { Text(tab) },
              colors = NavigationBarItemDefaults.colors(selectedIconColor = Green, indicatorColor = Color(0xFFDCEFE2)))
          }
        }
      }
    }
    confirm?.let { row ->
      AlertDialog(
        onDismissRequest = { if (!busy) confirm = null },
        title = { Text("Konfirmasi penerimaan") },
        text = { Text("Pastikan dana ${money(row.optLong("amount"))} dari ${row.optString("name")} sudah diterima bendahara.") },
        confirmButton = { TextButton(enabled = !busy, onClick = { run { mutate("transactions/${row.optInt("id")}/confirm", JSONObject()); confirm = null } }) { Text("Dana sudah diterima") } },
        dismissButton = { TextButton(enabled = !busy, onClick = { confirm = null }) { Text("Batal") } }
      )
    }
  }
}

@Composable private fun ErrorText(message: String) {
  Text(message, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(vertical = 8.dp, horizontal = 16.dp), style = MaterialTheme.typography.bodySmall)
}
@Composable private fun SummaryLine(label: String, value: String) {
  Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
    Text(label); Text(value, fontWeight = FontWeight.SemiBold)
  }
}
@Composable private fun TransactionCard(row: JSONObject) {
  Card(modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
    Column(Modifier.padding(16.dp)) {
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(row.optString("name"), modifier = Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
        Text(money(row.optLong("amount")), color = Green, fontWeight = FontWeight.Bold)
      }
      Text("${row.optString("category")} · ${row.optString("date")}", style = MaterialTheme.typography.bodySmall)
      Text("${row.optString("type")} · ${row.optString("status")}", style = MaterialTheme.typography.bodySmall, color = Color.DarkGray)
    }
  }
}
@Composable private fun TransactionList(rows: List<JSONObject>, modifier: Modifier = Modifier) {
  LazyColumn(modifier = modifier, contentPadding = PaddingValues(16.dp)) {
    item { Text("Transaksi kas", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold) }
    if (rows.isEmpty()) item { Text("Belum ada transaksi.", modifier = Modifier.padding(vertical = 16.dp)) }
    items(rows, key = { it.optInt("id") }) { TransactionCard(it) }
  }
}
