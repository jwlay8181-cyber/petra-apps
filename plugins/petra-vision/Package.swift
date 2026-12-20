// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PetraVision",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "PetraVision", targets: ["PetraVisionPlugin"]),
        .library(name: "PetraVisionCore", targets: ["PetraVisionCore"]),
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")
    ],
    targets: [
        .target(name: "PetraVisionCore", path: "ios/Sources/PetraVisionCore"),
        .target(
            name: "PetraVisionPlugin",
            dependencies: ["PetraVisionCore", .product(name: "Capacitor", package: "capacitor")],
            path: "ios/Sources/PetraVisionPlugin"),
    ]
)
