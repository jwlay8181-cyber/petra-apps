import com.petra.docs.domain.*
import java.io.File
import java.security.MessageDigest
import java.time.LocalDate

fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }.take(16)

fun main(args: Array<String>) {
    when (args[0]) {
        "write" -> {
            val w = Worker(7, "AMINA TEST WORKER", nameAr = "أمينة", passportNo = "X12345678", nationality = "NGA", birthDate = LocalDate.of(1990, 1, 15), sex = 'F',
                passportExpiry = LocalDate.of(2030, 12, 2), status = WorkerStatus.ARRIVED, createdAt = 1700000000000, birthPlace = "LAGOS",
                passportIssue = LocalDate.of(2025, 12, 3), entryDate = LocalDate.of(2026, 12, 3), entryPort = "مطار بغداد الدولي", photo = "p1.enc")
            val s = Sponsor(3, "أبو أحمد", phone = "07700000000", createdAt = 1700000000001)
            val d = Document(11, DocType.VISA, workerId = 7, title = "فيزا", storedName = "d1.enc", mime = "image/jpeg", number = "AA1835230",
                issueDate = LocalDate.of(2026, 12, 3), expiryDate = LocalDate.of(2027, 1, 31), source = ExtractionSource.MRZ, createdAt = 1700000000002)
            val big = ByteArray(600_000) { (it * 7 % 251).toByte() }
            File(args[1]).outputStream().use { out ->
                Backup.write(out, "Petra#2026".toCharArray(), Snapshot(listOf(w), listOf(s), listOf(d), mapOf("manager_name" to "محمد فدعم العريض")),
                    listOf("p1.enc" to { "photo-bytes".toByteArray().inputStream() }, "d1.enc" to { big.inputStream() }))
            }
        }
        "read" -> {
            val files = sortedMapOf<String, String>()
            val snap = File(args[1]).inputStream().use { Backup.read(it, args[2].toCharArray()) { n, input -> val b = input.readBytes(); files[n] = "${b.size}:${sha(b)}" } }
            println("counts workers=${snap.workers.size} sponsors=${snap.sponsors.size} documents=${snap.documents.size} files=${files.size} withPhoto=${snap.workers.count { it.photo.isNotEmpty() && files.containsKey(it.photo) }} docsWithFile=${snap.documents.count { files.containsKey(it.storedName) }}")
            println("names=" + snap.workers.joinToString(";") { it.nameEn + "|" + it.passportNo + "|" + it.status })
            if (snap.workers.size != 1) return
            val w = snap.workers.single(); val d = snap.documents.single()
            println("worker=${w.id}|${w.nameEn}|${w.nameAr}|${w.passportNo}|${w.birthDate}|${w.sex}|${w.status}|${w.birthPlace}|${w.passportIssue}|${w.entryDate}|${w.entryPort}|${w.photo}")
            println("sponsor=${snap.sponsors.single().nameAr}|${snap.sponsors.single().phone}")
            println("doc=${d.type}|${d.number}|${d.issueDate}|${d.expiryDate}|${d.storedName}|${d.source}")
            println("settings=${snap.settings}")
            println("files=$files")
        }
    }
}
