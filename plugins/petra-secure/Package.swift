// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PetraSecure",
    platforms: [.iOS(.v16)],
    products: [.library(name: "PetraSecure", targets: ["PetraSecurePlugin"])],
    dependencies: [.package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")],
    targets: [
        .target(name: "PetraSecurePlugin", dependencies: [.product(name: "Capacitor", package: "capacitor")], path: "ios/Sources/PetraSecurePlugin"),
    ]
)
