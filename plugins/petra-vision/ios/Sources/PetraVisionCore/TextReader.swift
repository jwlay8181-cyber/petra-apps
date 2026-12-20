import Foundation
import CoreGraphics
import Vision

/// كلمة مقروءة بإحداثيات الصورة (البكسل، الأصل بالزاوية العليا اليسرى).
public struct OCRWord: Codable, Equatable {
    public let text: String
    public let conf: Double
    public let x0: Double, y0: Double, x1: Double, y1: Double
    public let line: Int
}

/// قراءة النص بمحرك آبل (Vision) على الجهاز نفسه: بدون نت وبدون أي خادم.
public enum TextReader {
    /// - fast: قراءة أسرع وأقل دقة (للمعاينة).
    public static func recognize(_ image: CGImage, fast: Bool = false) throws -> [OCRWord] {
        let W = Double(image.width), H = Double(image.height)
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = fast ? .fast : .accurate
        // بدون تصحيح لغوي: الأسماء والأرقام والسطر السفلي (MRZ) لازم تنقرا مثل ما هي
        request.usesLanguageCorrection = false
        request.recognitionLanguages = ["en-US"]
        request.minimumTextHeight = 0
        let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
        try handler.perform([request])
        var out: [OCRWord] = []
        for (li, obs) in (request.results ?? []).enumerated() {
            guard let cand = obs.topCandidates(1).first else { continue }
            let conf = Double(cand.confidence) * 100
            // كل كلمة (مقطع بين مسافتين) بمكانها، حتى نفصل الأعمدة مثل باقي البرنامج، والرموز (< / -) تبقى بمكانها
            out.append(contentsOf: Self.splitBySpaces(cand.string, cand: cand, conf: conf, obsBox: obs.boundingBox, W: W, H: H, line: li))
        }
        return out
    }

    /// يقسم السطر على المسافات (يحافظ على الرموز داخل الكلمات).
    static func splitBySpaces(_ text: String, cand: VNRecognizedText, conf: Double, obsBox: CGRect, W: Double, H: Double, line: Int) -> [OCRWord] {
        var res: [OCRWord] = []
        var start: String.Index? = nil
        var i = text.startIndex
        func flush(_ end: String.Index) {
            guard let s = start else { return }
            let r = s..<end
            let w = String(text[r])
            let rect = (try? cand.boundingBox(for: r)?.boundingBox) ?? obsBox
            res.append(word(w, conf, rect, W, H, line))
            start = nil
        }
        while i < text.endIndex {
            if text[i].isWhitespace { flush(i) } else if start == nil { start = i }
            i = text.index(after: i)
        }
        flush(text.endIndex)
        return res
    }

    static func word(_ t: String, _ conf: Double, _ r: CGRect, _ W: Double, _ H: Double, _ line: Int) -> OCRWord {
        // Vision: إحداثيات من 0 إلى 1 والأصل تحت يسار
        let x0 = Double(r.minX) * W, x1 = Double(r.maxX) * W
        let y0 = (1 - Double(r.maxY)) * H, y1 = (1 - Double(r.minY)) * H
        return OCRWord(text: t, conf: conf, x0: x0, y0: y0, x1: x1, y1: y1, line: line)
    }
}
