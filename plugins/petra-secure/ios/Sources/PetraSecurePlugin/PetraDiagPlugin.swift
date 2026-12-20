import Foundation
import Capacitor
import UIKit
import WebKit

/// تشخيص من جهة الآيفون نفسه (ما يعتمد على الجافاسكربت): بعد 12 ثانية من فتح التطبيق
/// يسأل الواجهة شنو صار بيها، وإذا ما بدت أو ما ردت يطلع رسالة بالسبب حتى تنصور.
@objc(PetraDiagPlugin)
public class PetraDiagPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PetraDiagPlugin"
    public let jsName = "PetraDiag"
    public let pluginMethods: [CAPPluginMethod] = []
    private var answered = false

    private var reloads = 0
    private var started = Date()

    override public func load() {
        started = Date()
        // حماية: إذا تحميل الواجهة علگ (يصير أحياناً على iOS 27 لما التطبيق ينفتح وهو مو بالواجهة)،
        // نعيد التحميل وحدنا. نفحص بعد 4 و 8 ثواني، وكل ما يرجع التطبيق للواجهة.
        for t in [6.0, 12.0] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in self?.recoverIfStuck() } }
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { self?.recoverIfStuck() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [weak self] in self?.check() }
    }

    /// الواجهة ما بدت أصلاً = الجافاسكربت مالتنا ما اشتغل (__boot مو موجود). بس هنا نعيد التحميل، حتى ما نقطع شغل المستخدم.
    private func recoverIfStuck() {
        guard let wv = bridge?.webView, reloads < 3 else { return }
        wv.evaluateJavaScript("typeof window.__boot === 'undefined' ? 'stuck' : 'ok'") { [weak self] result, _ in
            guard let self = self, (result as? String) != "ok" else { return }
            self.reloads += 1
            self.write("إعادة تحميل \(self.reloads) بعد \(Int(Date().timeIntervalSince(self.started))) ثانية\n" + self.info())
            if wv.url != nil { wv.reload() } else if let u = URL(string: "capacitor://localhost") { wv.load(URLRequest(url: u)) }
            // نتأكد مرة ثانية بعد شوية
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.recoverIfStuck() }
        }
    }

    private func info() -> String {
        guard let wv = bridge?.webView else { return "webView: nil" }
        let st = UIApplication.shared.applicationState; let app = st == .active ? "active" : st == .inactive ? "inactive" : "background"
        return "url: \(wv.url?.absoluteString ?? "nil")\nloading: \(wv.isLoading) hidden: \(wv.isHidden) alpha: \(wv.alpha) window: \(wv.window != nil) frame: \(Int(wv.frame.width))x\(Int(wv.frame.height))\napp: \(app) reloads: \(reloads) iOS: \(UIDevice.current.systemVersion)"
    }

    private func check() {
        guard let wv = bridge?.webView else { show("الواجهة ما موجودة", info()); return }
        let js = "JSON.stringify({b:String(window.__boot),e:(window.__bootErrors||[]).slice(0,6),t:((document.getElementById('app')||{}).innerText||'').length,v:document.visibilityState,c:typeof Capacitor,r:document.readyState})"
        answered = false
        wv.evaluateJavaScript(js) { [weak self] result, error in
            guard let self = self else { return }
            self.answered = true
            let s = (result as? String) ?? "error: \(error?.localizedDescription ?? "nil")"
            if s.contains("\"b\":\"ready") && !s.contains("\"t\":0,") { self.write("OK " + s + "\n" + self.info()); return } // التطبيق شغال
            self.show("التطبيق ما بدا", "js: \(s)\n\(self.info())")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            guard let self = self, !self.answered else { return }
            self.show("الواجهة ما ترد (متوقفة)", self.info())
        }
    }

    private func write(_ text: String) {
        let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("تشخيص.txt")
        try? (text + "\n").data(using: .utf8)?.write(to: url)
    }

    private func show(_ title: String, _ msg: String) {
        write(title + "\n" + msg + "\n" + Date().description)
        DispatchQueue.main.async {
            let root = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow ?? ($0 as? UIWindowScene)?.windows.first }.first?.rootViewController
            guard let vc = root ?? self.bridge?.viewController else { return }
            let a = UIAlertController(title: title, message: "صوّر هاي الرسالة ودزها\n\n" + msg, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "نسخ", style: .default) { _ in UIPasteboard.general.string = title + "\n" + msg })
            a.addAction(UIAlertAction(title: "تمام", style: .cancel))
            var top = vc; while let p = top.presentedViewController { top = p }
            top.present(a, animated: true)
        }
    }
}
