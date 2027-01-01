package id.desa.kasdesa

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
internal fun VillageHeader(label: String, headline: String) {
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
            .background(Color(0xFF103F37))
    ) {
        Canvas(Modifier.align(Alignment.BottomEnd).fillMaxWidth().height(164.dp)) {
            val w = size.width
            val h = size.height
            drawCircle(Color(0xFFE9C880), h * .12f, Offset(w * .82f, h * .48f))
            val ridge = Path().apply {
                moveTo(0f, h)
                cubicTo(w * .28f, h * .98f, w * .58f, h * .90f, w * .73f, h * .65f)
                quadraticTo(w * .88f, h * .44f, w, h * .58f)
                lineTo(w, h); close()
            }
            drawPath(ridge, Color(0xFF347968))
            val meadow = Path().apply {
                moveTo(w * .26f, h)
                cubicTo(w * .53f, h * .72f, w * .78f, h * .91f, w, h * .66f)
                lineTo(w, h); close()
            }
            drawPath(meadow, Color(0xFF70AA88))
            for ((x, y) in listOf(.78f to .84f, .87f to .87f)) {
                val unit = h * .08f
                drawRect(Color(0xFFF5E6C9), Offset(w*x, h*y-unit), Size(unit*1.4f, unit))
                val roof = Path().apply {
                    moveTo(w*x-unit*.2f, h*y-unit)
                    lineTo(w*x+unit*.7f, h*y-unit*1.8f)
                    lineTo(w*x+unit*1.6f, h*y-unit); close()
                }
                drawPath(roof, Color(0xFFC8885C))
            }
        }
        Column(Modifier.fillMaxWidth().padding(22.dp)) {
            Text("K A S D E S A", color = Color(0xFFE9C880), fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(22.dp))
            Text(label, color = Color.White, fontSize = 14.sp)
            Text(headline, modifier = Modifier.fillMaxWidth(.78f), color = Color.White,
                fontSize = 26.sp, lineHeight = 31.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(20.dp))
        }
    }
}
