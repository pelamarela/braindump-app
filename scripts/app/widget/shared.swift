import Foundation

// What the app and its widget share: one folder with the list the page made (plan.json).
struct WItem: Codable, Hashable {
    var key: String, day: String, kind: String, title: String, time: String
    var end: Double?, icon: String?, color: String?
    var project: String?, dot: String? // work tasks only
    var name: String { (project.map { $0.isEmpty ? "" : $0 + "  " } ?? "") + title }
}
enum Shared {
    static let group = Bundle.main.object(forInfoDictionaryKey: "BraindumpGroup") as? String ?? ""
    static var plan: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("plan.json") }
    static var work: URL? { plan?.deletingLastPathComponent().appendingPathComponent("work.json") }
    private static func read<T: Decodable>(_ u: URL?) -> [T] { u.flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode([T].self, from: $0) } ?? [] }
    static func items() -> [WItem] { merged(read(plan), read(work)) }

    // each day: events, work tasks, then your own tasks and items, the order of the week on Home
    static func merged(_ own: [WItem], _ work: [WorkTask]) -> [WItem] {
        let mine = own.filter { $0.kind != "work" }
        let days = Set(mine.map(\.day)).union(work.flatMap(\.days)).sorted()
        return days.flatMap { d in
            let here = mine.filter { $0.day == d }
            return here.filter { $0.kind == "event" } + work.filter { $0.days.contains(d) }.map { $0.item(d) } + here.filter { $0.kind != "event" }
        }
    }
}

// A work task as the widget needs it. The Mac app takes these straight from the shared file (workfeed.swift), not from the page.
struct WorkTask: Codable, Hashable {
    var id: String, title: String, project: String, status: String, days: [String]
    // the dots of web/src/styles/work.css: red, blue, yellow
    static let dots = ["open": "#b4483b", "wait": "#1f5c86", "prog": "#e6b93a"]
    func item(_ day: String) -> WItem {
        WItem(key: "w:" + id, day: day, kind: "work", title: title.isEmpty ? "No name" : title, time: "", icon: "briefcase", project: project, dot: Self.dots[status] ?? Self.dots["open"])
    }
}
