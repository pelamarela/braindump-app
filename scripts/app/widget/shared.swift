import Foundation

// What the app and its widget share: one folder with the list the page made (plan.json).
struct WItem: Codable, Hashable {
    var key: String, day: String, kind: String, title: String, time: String
    var end: Double?, icon: String?, color: String?
}
enum Shared {
    static let group = Bundle.main.object(forInfoDictionaryKey: "BraindumpGroup") as? String ?? ""
    static var plan: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("plan.json") }
    static func items() -> [WItem] { plan.flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode([WItem].self, from: $0) } ?? [] }
}
