import Foundation
import WidgetKit

// The app's side of the widget (widget/): it writes down the list the page made ("wdgPlan", web/src/widget/data.js).
enum WidgetHost {
    static func redraw() { WidgetCenter.shared.reloadAllTimelines() }

    // macOS keeps the widget's process running through a rebuild and then refuses everything it draws ("Bundle version did not match").
    // So this app's own widget is ended when the app starts and after a build; macOS starts it again by itself for the redraw.
    static func restart() {
        let own = Bundle.main.bundlePath + "/Contents/PlugIns/braindumpWidget.appex/Contents/MacOS/braindumpWidget"
        let ps = Process(), out = Pipe()
        ps.executableURL = URL(fileURLWithPath: "/bin/ps"); ps.arguments = ["-axwwo", "pid=,command="]; ps.standardOutput = out
        guard (try? ps.run()) != nil else { redraw(); return }
        let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
        for line in text.split(separator: "\n") {
            let p = line.trimmingCharacters(in: .whitespaces).split(separator: " ", maxSplits: 1)
            if p.count == 2, p[1].hasPrefix(own), let pid = pid_t(p[0]) { kill(pid, SIGTERM) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { redraw() }
    }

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
