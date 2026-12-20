import com.petra.daily.domain.*
import java.io.File

// يكتب نسخة احتياطية بصيغة الأندرويد، ويقرا نسخة كتبها تطبيق الويب.
fun main(args: Array<String>) {
    val mode = args[0]
    if (mode == "write") {
        val s = Snapshot(
            workers = listOf(Worker(1, "مريم", "07701234567", "", 1000), Worker(2, "زينب", "", "ملاحظة 😊", 2000)),
            categories = DefaultCategories.all,
            txs = listOf(
                Tx(1, TxType.INCOME, Currency.IQD, 25000, 1765900000000, 1, 1, "بيت أبو أحمد", "", 1, 1),
                Tx(2, TxType.INCOME, Currency.IQD, 30000, 1765903600000, 3, 2, "", "عصراً", 2, 2),
                Tx(3, TxType.EXPENSE, Currency.IQD, 12500, 1765907200000, 20, null, "سوق", "مواد", 3, 3),
                Tx(4, TxType.INCOME, Currency.USD, 1050, 1765910800000, 2, 1, "", "", 4, 4),
            ),
            settings = mapOf("manager_name" to "محمد فدعم العريض", "company_name" to "أضواء البتراء", "opening_IQD" to "250000"),
        )
        File(args[1]).writeBytes(BackupCodec.encrypt(s, "Petra#2026".toCharArray()))
        println("wrote")
    } else {
        val s = BackupCodec.decrypt(File(args[1]).readBytes(), args[2].toCharArray())
        val err = SnapshotValidator.check(s)
        val l = Ledger(s.txs)
        println("workers=${s.workers.size} txs=${s.txs.size} cats=${s.categories.size} iqd=${l.cash(Currency.IQD)} usd=${l.cash(Currency.USD)} manager=${s.settings["manager_name"]} names=${s.workers.joinToString("|") { it.name }} valid=${err == null}")
    }
}
