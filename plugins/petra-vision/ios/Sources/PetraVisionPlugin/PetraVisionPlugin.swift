import Foundation
import Capacitor
import UIKit
import PetraVisionCore

/// جسر بين التطبيق (جافاسكربت) ومحرك القراءة مال آبل.
@objc(PetraVisionPlugin)
public class PetraVisionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PetraVisionPlugin"
    public let jsName = "PetraVision"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
    ]
    private let queue = DispatchQueue(label: "petra.vision", qos: .userInitiated)

    /// { image: base64 (JPEG/PNG), fast?: bool } ← { words: [...] }
    @objc func recognize(_ call: CAPPluginCall) {
        guard let b64 = call.getString("image"), let data = Data(base64Encoded: b64),
              let ui = UIImage(data: data), let cg = ui.cgImage else {
            call.reject("الصورة مو صالحة"); return
        }
        let fast = call.getBool("fast") ?? false
        queue.async {
            do {
                let words = try TextReader.recognize(cg, fast: fast)
                call.resolve(["words": words.map { ["text": $0.text, "conf": $0.conf, "x0": $0.x0, "y0": $0.y0, "x1": $0.x1, "y1": $0.y1, "line": $0.line] }])
            } catch {
                call.reject("ما گدرت أقرا الصورة: \(error.localizedDescription)")
            }
        }
    }
}
