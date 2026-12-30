import Cocoa
import EventKit
import Vision
import CoreImage
import WebKit

// Apple Calendar for braindump's screens. The page calls
//   window.webkit.messageHandlers.calendar.postMessage({ op, ... })  -> a promise
// and hears about changes made elsewhere through window.__calChanged(). Nothing here is stored or sent anywhere.
struct CalError: Error { let text: String }

final class CalendarBridge: NSObject, WKScriptMessageHandlerWithReply {
    let store = EKEventStore()
    weak var web: WKWebView?
    let host: String
    private var waiting: DispatchWorkItem?

    init(host: String) {
        self.host = host
        super.init()
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            // one saved event sends several of these
            self?.waiting?.cancel()
            let w = DispatchWorkItem { self?.web?.evaluateJavaScript("window.__calChanged && window.__calChanged(); window.__remChanged && window.__remChanged(); window.__ntfChanged && window.__ntfChanged()") }
            self?.waiting = w
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: w)
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        // only braindump's own page may ask
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == host,
              let b = m.body as? [String: Any], let op = b["op"] as? String else { reply(nil, "Not allowed"); return }
        func run(_ f: () throws -> Any) {
            do { reply(try f(), nil) } catch let e as CalError { reply(nil, e.text) } catch { reply(nil, error.localizedDescription) }
        }
        switch op {
        case "status": reply(["access": access()], nil)
        case "connect":
            store.requestFullAccessToEvents { _, _ in
                DispatchQueue.main.async { self.store.reset(); reply(["access": self.access()], nil) }
            }
        case "settings":
            if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars") { NSWorkspace.shared.open(u) }
            reply(["ok": true], nil)
        case "list": run { try list(b) }
        case "save": run { try save(b) }
        case "delete": run { try remove(b) }
        case "cutout":
            guard let s = b["data"] as? String, let d = Data(base64Encoded: s) else { reply(nil, "No picture"); return }
            DispatchQueue.global(qos: .userInitiated).async {
                let png = cutout(d)
                DispatchQueue.main.async { reply(["png": png?.base64EncodedString() ?? NSNull()] as [String: Any], nil) }
            }
        default: op.hasPrefix("art-") ? Artifacts.shared.ask(op, b, reply) : op.hasPrefix("wdg") ? WidgetHost.ask(op, b, reply) : op.hasPrefix("login") ? Login.ask(op, b, reply) : op.hasPrefix("ntf") ? Notices.shared.ask(op, b, reply) : reminders(op, b, reply)
        }
    }

    func access() -> String {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .fullAccess: return "full"
        case .notDetermined: return "ask"
        default: return "denied"
        }
    }
    func need() throws { if access() != "full" { throw CalError(text: "braindump has no access to your calendar") } }

    // ---------- reading ----------
    func list(_ b: [String: Any]) throws -> Any {
        try need()
        guard let from = date(b["from"]), let to = date(b["to"]), to > from else { throw CalError(text: "Bad dates") }
        let off = switchedOff()
        let cals = store.calendars(for: .event).filter { !off.contains($0.calendarIdentifier) }
        let evs = cals.isEmpty ? [] : store.events(matching: store.predicateForEvents(withStart: from, end: to, calendars: cals))
        let def = store.defaultCalendarForNewEvents?.calendarIdentifier
        return [
            "calendars": cals.map { c in
                ["id": c.calendarIdentifier, "name": c.title, "color": hex(c.cgColor), "source": c.source?.title ?? "",
                 "writable": c.allowsContentModifications, "birthdays": c.type == .birthday, "main": c.calendarIdentifier == def] as [String: Any]
            },
            "events": evs.filter { $0.status != .canceled && !declined($0) }.map(shape),
        ]
    }

    // calendars without a tick in the Calendar app's own list; they stay out of braindump too
    func switchedOff() -> Set<String> {
        let app = "com.apple.iCal" as CFString
        CFPreferencesAppSynchronize(app)
        let d = CFPreferencesCopyAppValue("DisabledCalendars" as CFString, app) as? [String: Any]
        return Set(d?["MainWindow"] as? [String] ?? [])
    }

    func declined(_ e: EKEvent) -> Bool { e.attendees?.first(where: { $0.isCurrentUser })?.participantStatus == .declined }

    func shape(_ e: EKEvent) -> [String: Any] {
        var o: [String: Any] = [
            "id": e.eventIdentifier ?? "", "cal": e.calendar?.calendarIdentifier ?? "", "title": e.title ?? "",
            "start": ms(e.startDate), "end": ms(e.endDate), "occ": ms(e.occurrenceDate ?? e.startDate), "allDay": e.isAllDay,
            "place": e.location ?? "", "notes": e.notes ?? "", "url": e.url?.absoluteString ?? "",
            "repeats": e.hasRecurrenceRules || e.isDetached, "guests": e.hasAttendees,
            "locked": !(e.calendar?.allowsContentModifications ?? false) || e.hasAttendees,
        ]
        if let a = e.alarms?.first, a.absoluteDate == nil { o["alert"] = Int(-a.relativeOffset / 60) }
        return o
    }

    // the very occurrence that was clicked, not just the first one of a repeating event
    func find(_ b: [String: Any]) throws -> EKEvent {
        guard let id = b["id"] as? String, let occ = date(b["occ"]) else { throw CalError(text: "Event not found") }
        let p = store.predicateForEvents(withStart: occ.addingTimeInterval(-40 * 86400), end: occ.addingTimeInterval(40 * 86400), calendars: nil)
        if let e = store.events(matching: p).first(where: { $0.eventIdentifier == id && abs(($0.occurrenceDate ?? $0.startDate).timeIntervalSince(occ)) < 1 }) { return e }
        if let e = store.event(withIdentifier: id), !e.hasRecurrenceRules { return e }
        throw CalError(text: "This event was changed or deleted in Calendar")
    }

    // ---------- writing: only the fields that were sent are touched ----------
    func save(_ b: [String: Any]) throws -> Any {
        try need()
        let old = b["id"] != nil
        let e = old ? try find(b) : EKEvent(eventStore: store)
        if old { try editable(e) }
        if let t = b["title"] as? String { e.title = t }
        if let c = b["cal"] as? String, c != e.calendar?.calendarIdentifier {
            guard let cal = store.calendar(withIdentifier: c), cal.allowsContentModifications else { throw CalError(text: "This calendar can’t be changed") }
            e.calendar = cal
        }
        if e.calendar == nil { e.calendar = store.defaultCalendarForNewEvents }
        if let d = b["allDay"] as? Bool { e.isAllDay = d }
        if let s = date(b["start"]) { e.startDate = s }
        if let s = date(b["end"]) { e.endDate = s }
        if let p = b["place"] as? String { e.location = p.isEmpty ? nil : p }
        if b.keys.contains("alert") {
            e.alarms = nil
            if let m = b["alert"] as? NSNumber { e.addAlarm(EKAlarm(relativeOffset: -m.doubleValue * 60)) }
        }
        guard e.endDate >= e.startDate else { throw CalError(text: "The end is before the start") }
        try store.save(e, span: span(b), commit: true)
        return shape(e)
    }

    func remove(_ b: [String: Any]) throws -> Any {
        try need()
        let e = try find(b)
        try editable(e)
        try store.remove(e, span: span(b), commit: true)
        return ["ok": true]
    }

    // changing an event with guests would email them, so those stay in Calendar
    func editable(_ e: EKEvent) throws {
        if e.hasAttendees { throw CalError(text: "This event has guests. Change it in Calendar.") }
        if !(e.calendar?.allowsContentModifications ?? false) { throw CalError(text: "This calendar can’t be changed") }
    }
    func span(_ b: [String: Any]) -> EKSpan { (b["all"] as? Bool) == true ? .futureEvents : .thisEvent }

    func date(_ v: Any?) -> Date? { (v as? NSNumber).map { Date(timeIntervalSince1970: $0.doubleValue / 1000) } }
    func ms(_ d: Date) -> Double { (d.timeIntervalSince1970 * 1000).rounded() }
    func hex(_ c: CGColor?) -> String {
        guard let c, let s = NSColor(cgColor: c)?.usingColorSpace(.sRGB) else { return "#8e8e93" }
        return String(format: "#%02x%02x%02x", Int(s.redComponent * 255 + 0.5), Int(s.greenComponent * 255 + 0.5), Int(s.blueComponent * 255 + 0.5))
    }
}

// Cuts the main thing out of a photo, on this Mac. nil when nothing stands out from the background.
func cutout(_ data: Data) -> Data? {
    guard var img = CIImage(data: data, options: [.applyOrientationProperty: true]) else { return nil }
    let side = max(img.extent.width, img.extent.height)
    if side > 1400 { img = img.transformed(by: CGAffineTransform(scaleX: 1400 / side, y: 1400 / side)) }
    let ctx = CIContext()
    guard let cg = ctx.createCGImage(img, from: img.extent) else { return nil }
    let h = VNImageRequestHandler(cgImage: cg)
    let r = VNGenerateForegroundInstanceMaskRequest()
    guard (try? h.perform([r])) != nil, let o = r.results?.first, !o.allInstances.isEmpty,
          let px = try? o.generateMaskedImage(ofInstances: o.allInstances, from: h, croppedToInstancesExtent: true) else { return nil }
    let out = CIImage(cvPixelBuffer: px)
    guard out.extent.width > 40, out.extent.height > 40, let cs = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
    return ctx.pngRepresentation(of: out, format: .RGBA8, colorSpace: cs)
}
