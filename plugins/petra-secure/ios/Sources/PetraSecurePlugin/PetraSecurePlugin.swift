import Foundation
import Capacitor
import LocalAuthentication
import Security

/// فتح التطبيق بالبصمة: الرمز السري ينحفظ بسلسلة مفاتيح الآيفون (Keychain) ومقفول بالبصمة نفسها،
/// يعني ما ينقرا إلا بعد ما يتأكد الآيفون من وجهك/إصبعك، ويروح لحاله إذا تغيرت البصمات المسجلة.
@objc(PetraSecurePlugin)
public class PetraSecurePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PetraSecurePlugin"
    public let jsName = "PetraSecure"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise),
    ]
    private let queue = DispatchQueue(label: "petra.secure", qos: .userInitiated)
    private var service: String { (Bundle.main.bundleIdentifier ?? "petra") + ".biometric" }
    private let account = "pin"

    private func biometry() -> (available: Bool, type: String, reason: String) {
        let ctx = LAContext()
        var err: NSError?
        let ok = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
        let type: String
        switch ctx.biometryType {
        case .faceID: type = "faceID"
        case .touchID: type = "touchID"
        case .opticID: type = "opticID"
        default: type = "none"
        }
        return (ok, type, err?.localizedDescription ?? "")
    }

    private func itemExists() -> Bool {
        let ctx = LAContext()
        ctx.interactionNotAllowed = true // بس نتأكد إنه موجود بدون ما نطلب البصمة
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecAttrAccount as String: account, kSecUseAuthenticationContext as String: ctx]
        let s = SecItemCopyMatching(q as CFDictionary, nil)
        return s == errSecSuccess || s == errSecInteractionNotAllowed
    }

    @objc func status(_ call: CAPPluginCall) {
        let b = biometry()
        call.resolve(["available": b.available, "type": b.type, "enabled": itemExists(), "reason": b.reason])
    }

    @objc func enable(_ call: CAPPluginCall) {
        guard let secret = call.getString("secret"), let data = secret.data(using: .utf8) else { call.reject("ماكو رمز"); return }
        var cfErr: Unmanaged<CFError>?
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, &cfErr) else {
            call.reject("البصمة مو متوفرة"); return
        }
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(base as CFDictionary)
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessControl as String] = access
        let s = SecItemAdd(add as CFDictionary, nil)
        if s == errSecSuccess { call.resolve(["enabled": true]) } else { call.reject("ما گدرت أفعّل البصمة (\(s))") }
    }

    @objc func unlock(_ call: CAPPluginCall) {
        let reason = call.getString("reason") ?? "افتح التطبيق"
        queue.async {
            let ctx = LAContext()
            ctx.localizedReason = reason
            ctx.localizedFallbackTitle = "" // ما نعرض «أدخل رمز الآيفون»: البديل هو رمز التطبيق نفسه
            let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: self.service,
                                    kSecAttrAccount as String: self.account, kSecReturnData as String: true,
                                    kSecUseAuthenticationContext as String: ctx]
            var out: AnyObject?
            let s = SecItemCopyMatching(q as CFDictionary, &out)
            switch s {
            case errSecSuccess:
                if let d = out as? Data, let secret = String(data: d, encoding: .utf8) { call.resolve(["secret": secret]) }
                else { call.reject("تالف", "broken") }
            case errSecUserCanceled: call.reject("انلغت", "cancel")
            case errSecItemNotFound: call.reject("البصمة مو مفعلة أو تغيرت البصمات بالآيفون", "notFound")
            case errSecAuthFailed: call.reject("البصمة ما تطابقت", "failed")
            default: call.reject("ما گدرت أتحقق (\(s))", "error")
            }
        }
    }

    @objc func disable(_ call: CAPPluginCall) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(base as CFDictionary)
        call.resolve(["enabled": false])
    }
}
