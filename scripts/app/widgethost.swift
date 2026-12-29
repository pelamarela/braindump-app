import Foundation
import WidgetKit

// The app's side of the widget (widget/): it writes down the list the page made ("wdgPlan", web/src/widget/data.js).
enum WidgetHost {
    static func redraw() { WidgetCenter.shared.reloadAllTimelines() }

    // macOS gives a newly added widget the last drawing it kept, which can be old: redraw as soon as there is one more
    private static var placed: Int?
    static func watch() {
        Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { _ in
            WidgetCenter.shared.getCurrentConfigurations { r in
                guard case .success(let all) = r else { return }
                DispatchQueue.main.async { if let was = placed, all.count > was { redraw() }; placed = all.count }
            }
        }
    }

    static func ask(_ op: String, _ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        guard op == "wdgPlan", let list = b["list"], let d = try? JSONSerialization.data(withJSONObject: list), let file = Shared.plan else { reply(nil, "Unknown"); return }
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try d.write(to: file, options: .atomic)
        } catch { reply(nil, error.localizedDescription); return }
        redraw()
        reply(["ok": true], nil)
    }
}
