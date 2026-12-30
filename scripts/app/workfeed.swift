import Foundation

// Work tasks for the widget, straight from the shared file (only ever read). It needs neither the page nor the server.
// While the file is missing or broken, the widget keeps the last version.
enum WorkFeed {
    static let file = URL(fileURLWithPath: project).appendingPathComponent("../../shared-schedule/schedule.json").standardizedFileURL
    static func start() {
        check()
        let t = Timer(timeInterval: 15, repeats: true) { _ in check() }
        RunLoop.main.add(t, forMode: .common)
    }

    // one task the file got wrong must not lose the others; finished ones are left out, like your own
    static func parse(_ d: Data) -> [WorkTask]? {
        guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let list = o["tasks"] as? [Any] else { return nil }
        func text(_ v: Any?) -> String { ((v as? String) ?? (v as? NSNumber)?.stringValue ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
        return list.compactMap { $0 as? [String: Any] }.filter { !text($0["id"]).isEmpty && text($0["status"]) != "done" }.map {
            WorkTask(id: text($0["id"]), title: text($0["title"]), project: text($0["project"]), status: text($0["status"]), days: (($0["days"] as? [Any]) ?? []).compactMap { $0 as? String })
        }
    }
    static func check(from file: URL = file, to out: URL? = Shared.work, changed: () -> Void = WidgetHost.redraw) {
        guard let out, let d = try? Data(contentsOf: file), let tasks = parse(d) else { return }
        let enc = JSONEncoder(); enc.outputFormatting = .sortedKeys
        guard let new = try? enc.encode(tasks), new != (try? Data(contentsOf: out)) else { return }
        try? FileManager.default.createDirectory(at: out.deletingLastPathComponent(), withIntermediateDirectories: true)
        if (try? new.write(to: out, options: .atomic)) != nil { changed() }
    }
}
