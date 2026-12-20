import UIKit
import AVFoundation
import Capacitor

// تشغيل بـ UIKit مباشرة (بدل SwiftUI): الشاشة مال Capacitor تصير هي الأساسية بالنافذة،
// وهذا يضمن إن الآيفون يعتبر الواجهة ظاهرة، فتشتغل مؤقتات الجافاسكربت والتحديثات طبيعي.
@main
class PetraAppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // تطبيق طبّال: الصوت يطلع حتى لو زر الصامت مفعّل
        if Bundle.main.bundleIdentifier?.hasSuffix(".tabbal") == true {
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
            try? AVAudioSession.sharedInstance().setActive(true)
        }
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        c.delegateClass = PetraSceneDelegate.self
        return c
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        return .portrait
    }
}

class PetraSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        window.backgroundColor = UIColor(red: 7 / 255, green: 20 / 255, blue: 35 / 255, alpha: 1)
        window.rootViewController = CAPBridgeViewController()
        window.makeKeyAndVisible()
        self.window = window
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for ctx in URLContexts { _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: ctx.url, options: [:]) }
    }
}
