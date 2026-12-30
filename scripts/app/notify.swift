import Cocoa
import UserNotifications
import WebKit

// Banners, macOS's own, through the same door as the calendar (calendar.swift): ops that start with "ntf".
// The page sends the whole list of coming banners ("ntfPlan", web/src/notify/data.js) and macOS keeps it, so they also
// come while braindump is closed. A click, Done or Later comes back here; Later is settled here, the rest goes to the page.
final class Notices: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notices()
    weak var web: WKWebView?
    private let center = UNUserNotificationCenter.current()
    private var pageReady = false
    private var acts: [[String: Any]] = [] // clicked before the page was ready

    func start() {
        center.delegate = self
        let done = UNNotificationAction(identifier: "done", title: "Done"), later = UNNotificationAction(identifier: "later", title: "Later")
        center.setNotificationCategories([UNNotificationCategory(identifier: "tasks", actions: [done, later], intentIdentifiers: []),
                                          UNNotificationCategory(identifier: "tasks-done", actions: [done], intentIdentifiers: [])])
    }
    // the page is loading again: hold clicks until it says it is ready
    func pageGone() { pageReady = false }

    func ask(_ op: String, _ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let ok: [String: Any] = ["ok": true]
        switch op {
        case "ntfStatus": access { reply(["access": $0], nil) }
        case "ntfAllow": center.requestAuthorization(options: [.alert, .sound]) { _, _ in self.access { reply(["access": $0], nil) } }
        case "ntfSettings":
            if let u = URL(string: "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=\(Bundle.main.bundleIdentifier ?? "")") { NSWorkspace.shared.open(u) }
            reply(ok, nil)
        case "ntfSound":
            if let s = b["sound"] as? String { NSSound(named: s)?.stop(); NSSound(named: s)?.play() }
            reply(ok, nil)
        case "ntfTest":
            let c = UNMutableNotificationContent()
            c.title = "Test from braindump"; c.body = "Your banners work"; c.sound = sound(b["sound"])
            center.add(UNNotificationRequest(identifier: "test", content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false))) { e in
                DispatchQueue.main.async { reply(e == nil ? ok : nil, e?.localizedDescription) }
            }
        case "ntfReady":
            pageReady = true
            reply(["acts": acts], nil); acts = []
        case "ntfPlan": plan(b); reply(ok, nil)
        default: reply(nil, "Unknown")
        }
    }

    private func access(_ done: @escaping (String) -> Void) {
        center.getNotificationSettings { s in
            let a = s.authorizationStatus == .notDetermined ? "ask" : s.authorizationStatus != .authorized || s.alertStyle == .none ? "denied" : "full"
            DispatchQueue.main.async { done(a) }
        }
    }
    // the sounds are copied into the app by build.sh: macOS only plays a banner's sound from there
    private func sound(_ v: Any?) -> UNNotificationSound? {
        guard let n = v as? String, !n.isEmpty else { return nil }
        return UNNotificationSound(named: UNNotificationSoundName(n + ".aiff"))
    }

    // the new list takes the place of the old one; what was put off with Later stays while its task is open
    private func plan(_ b: [String: Any]) {
        let list = b["list"] as? [[String: Any]] ?? [], open = Set(b["open"] as? [String] ?? [])
        let ids = Set(list.compactMap { $0["id"] as? String })
        let gone: (String) -> Bool = { ($0.hasPrefix("t:") || $0.hasPrefix("r:")) && !open.contains($0) }
        center.getPendingNotificationRequests { old in
            self.center.removePendingNotificationRequests(withIdentifiers: old.map(\.identifier).filter { id in
                id == "test" ? false : id.hasPrefix("later:") ? gone(String(id.dropFirst(6))) : !ids.contains(id)
            })
            for n in list {
                guard let id = n["id"] as? String, let at = n["at"] as? Double else { continue }
                let c = UNMutableNotificationContent()
                c.title = n["title"] as? String ?? ""; c.body = n["body"] as? String ?? ""; c.sound = self.sound(n["sound"])
                c.categoryIdentifier = n["kind"] as? String ?? ""
                var info: [String: Any] = ["key": id, "later": b["later"] as? String ?? "60", "hour": b["hour"] as? Int ?? 540]
                for k in ["start", "person"] { if let v = n[k], !(v is NSNull) { info[k] = v } }
                c.userInfo = info
                self.center.add(UNNotificationRequest(identifier: id, content: c, trigger: self.moment(Date(timeIntervalSince1970: at / 1000))))
            }
        }
        // a task that is done needs no banner in Notification Centre either
        center.getDeliveredNotifications { shown in
            self.center.removeDeliveredNotifications(withIdentifiers: shown.map(\.request.identifier).filter { gone($0.hasPrefix("later:") ? String($0.dropFirst(6)) : $0) })
        }
    }
    private func moment(_ d: Date) -> UNCalendarNotificationTrigger {
        UNCalendarNotificationTrigger(dateMatching: Calendar(identifier: .gregorian).dateComponents([.year, .month, .day, .hour, .minute, .second], from: d), repeats: false)
    }

    // braindump in front still shows its banners
    func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .list, .sound])
    }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        let old = r.notification.request, info = old.content.userInfo
        guard let key = info["key"] as? String else { done(); return } // the test banner
        if r.actionIdentifier == "later", let content = old.content.mutableCopy() as? UNMutableNotificationContent {
            let hour = info["hour"] as? Int ?? 540, cal = Calendar(identifier: .gregorian), v = info["later"] as? String ?? "60"
            let next = Int(v).map { Date().addingTimeInterval(Double($0) * 60) }
                ?? cal.date(bySettingHour: hour / 60, minute: hour % 60, second: 0, of: cal.date(byAdding: .day, value: 1, to: Date())!)!
            c.add(UNNotificationRequest(identifier: "later:" + key, content: content, trigger: moment(next))) { _ in done() }
            return
        }
        guard r.actionIdentifier == "done" || r.actionIdentifier == UNNotificationDefaultActionIdentifier else { done(); return }
        var a: [String: Any] = ["key": key, "act": r.actionIdentifier == "done" ? "done" : "open"]
        for k in ["start", "person"] { if let v = info[k] { a[k] = v } }
        DispatchQueue.main.async {
            if a["act"] as? String == "open" { NSApp.activate(ignoringOtherApps: true); self.web?.window?.makeKeyAndOrderFront(nil) }
            if self.pageReady, let web = self.web, let d = try? JSONSerialization.data(withJSONObject: a), let s = String(data: d, encoding: .utf8) {
                web.evaluateJavaScript("window.__ntfAct(\(s)); 0")
            } else { self.acts.append(a) }
            done()
        }
    }
}
