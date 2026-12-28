import Cocoa
import EventKit

// Apple Reminders for braindump's screens, through the same door as the calendar (calendar.swift): ops that start with "rem".
// The page hears about changes made elsewhere through window.__remChanged().
extension CalendarBridge {
    func reminders(_ op: String, _ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        func run(_ f: () throws -> Any) {
            do { reply(try f(), nil) } catch let e as CalError { reply(nil, e.text) } catch { reply(nil, error.localizedDescription) }
        }
        switch op {
        case "remStatus": reply(["access": remAccess()], nil)
        case "remConnect":
            store.requestFullAccessToReminders { _, _ in
                DispatchQueue.main.async { self.store.reset(); reply(["access": self.remAccess()], nil) }
            }
        case "remSettings":
            if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Reminders") { NSWorkspace.shared.open(u) }
            reply(["ok": true], nil)
        case "remList":
            guard remAccess() == "full" else { reply(nil, noReminders); return }
            let lists = store.calendars(for: .reminder), main = store.defaultCalendarForNewReminders()?.calendarIdentifier
            store.fetchReminders(matching: store.predicateForReminders(in: lists)) { found in
                DispatchQueue.main.async {
                    guard let found else { reply(nil, "Your reminders didn’t load"); return }
                    reply([
                        "lists": lists.map { ["id": $0.calendarIdentifier, "name": $0.title, "color": self.hex($0.cgColor), "writable": $0.allowsContentModifications, "main": $0.calendarIdentifier == main] as [String: Any] },
                        "items": found.map(self.remShape),
                    ] as [String: Any], nil)
                }
            }
        case "remSave": run { try remSave(b) }
        case "remDelete":
            run {
                let r = try remFind(b)
                try store.remove(r, commit: true)
                return ["ok": true]
            }
        case "remNewList":
            run {
                try remNeed()
                guard let name = b["name"] as? String, !name.isEmpty else { throw CalError(text: "The list needs a name") }
                guard let source = store.defaultCalendarForNewReminders()?.source ?? store.calendars(for: .reminder).first?.source else { throw CalError(text: "Make a list in Reminders first") }
                let c = EKCalendar(for: .reminder, eventStore: store)
                c.title = name; c.source = source
                try store.saveCalendar(c, commit: true)
                return ["id": c.calendarIdentifier]
            }
        case "remRenameList":
            run {
                try remNeed()
                guard let id = b["list"] as? String, let name = b["name"] as? String, !name.isEmpty, let c = store.calendar(withIdentifier: id),
                      c.allowedEntityTypes.contains(.reminder), !c.isImmutable else { throw CalError(text: "This list can’t be renamed") }
                c.title = name
                try store.saveCalendar(c, commit: true)
                return ["ok": true]
            }
        // the list with everything in it, on every device: the page asks for a second click first
        case "remDeleteList":
            run {
                try remNeed()
                guard let id = b["list"] as? String, let c = store.calendar(withIdentifier: id),
                      c.allowedEntityTypes.contains(.reminder), !c.isImmutable else { throw CalError(text: "This list can’t be deleted") }
                try store.removeCalendar(c, commit: true)
                return ["ok": true]
            }
        default: reply(nil, "Unknown")
        }
    }

    var noReminders: String { "braindump has no access to your reminders" }
    func remNeed() throws { if remAccess() != "full" { throw CalError(text: noReminders) } }
    func remAccess() -> String {
        switch EKEventStore.authorizationStatus(for: .reminder) {
        case .fullAccess: return "full"
        case .notDetermined: return "ask"
        default: return "denied"
        }
    }

    func remShape(_ r: EKReminder) -> [String: Any] {
        var o: [String: Any] = [
            "id": r.calendarItemIdentifier, "list": r.calendar?.calendarIdentifier ?? "", "title": r.title ?? "", "notes": r.notes ?? "",
            "done": r.isCompleted, "repeats": r.hasRecurrenceRules, "created": ms(r.creationDate ?? Date(timeIntervalSince1970: 0)),
        ]
        if let d = r.completionDate { o["doneAt"] = ms(d) }
        if let c = r.dueDateComponents, let y = c.year, let m = c.month, let d = c.day {
            o["due"] = String(format: "%04d-%02d-%02d", y, m, d)
            if let h = c.hour { o["time"] = String(format: "%02d:%02d", h, c.minute ?? 0) }
        }
        return o
    }

    func remFind(_ b: [String: Any]) throws -> EKReminder {
        try remNeed()
        guard let id = b["id"] as? String, let r = store.calendarItem(withIdentifier: id) as? EKReminder else { throw CalError(text: "This reminder was changed or deleted in Reminders") }
        guard r.calendar?.allowsContentModifications ?? false else { throw CalError(text: "This list can’t be changed") }
        return r
    }

    // only the fields that were sent are touched; `due` and `time` always come together
    func remSave(_ b: [String: Any]) throws -> Any {
        try remNeed()
        let r = b["id"] != nil ? try remFind(b) : EKReminder(eventStore: store)
        if let l = b["list"] as? String, l != r.calendar?.calendarIdentifier {
            guard let c = store.calendar(withIdentifier: l), c.allowedEntityTypes.contains(.reminder), c.allowsContentModifications else { throw CalError(text: "This list can’t be changed") }
            r.calendar = c
        }
        if r.calendar == nil { r.calendar = store.defaultCalendarForNewReminders() }
        if let t = b["title"] as? String { r.title = t }
        if let n = b["notes"] as? String { r.notes = n.isEmpty ? nil : n }
        if b.keys.contains("due") { try setDue(r, b["due"] as? String, b["time"] as? String) }
        // { every: 1, unit: "year" | "month" | "week" | "day" }, only sent for a new reminder that repeats
        if let p = b["repeat"] as? [String: Any], let n = p["every"] as? Int, n > 0 {
            let units: [String: EKRecurrenceFrequency] = ["year": .yearly, "month": .monthly, "week": .weekly, "day": .daily]
            guard let u = units[p["unit"] as? String ?? ""], r.dueDateComponents != nil else { throw CalError(text: "A repeating reminder needs a date") }
            for old in r.recurrenceRules ?? [] { r.removeRecurrenceRule(old) }
            r.addRecurrenceRule(EKRecurrenceRule(recurrenceWith: u, interval: n, end: nil))
        }
        if let d = b["done"] as? Bool, d != r.isCompleted { r.isCompleted = d }
        try store.save(r, commit: true)
        return remShape(r)
    }

    // The alert at the due time moves with it. Alerts set for another moment, or for a place, stay as they are.
    func setDue(_ r: EKReminder, _ day: String?, _ time: String?) throws {
        let cal = Calendar(identifier: .gregorian)
        let old = r.dueDateComponents.flatMap { $0.hour == nil ? nil : cal.date(from: $0) }
        for a in r.alarms ?? [] { if let d = a.absoluteDate, let o = old, abs(d.timeIntervalSince(o)) < 60 { r.removeAlarm(a) } }
        guard let day else {
            if r.hasRecurrenceRules { throw CalError(text: "A repeating reminder needs a date") }
            r.startDateComponents = nil; r.dueDateComponents = nil
            return
        }
        let p = day.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { throw CalError(text: "Bad date") }
        var c = DateComponents(calendar: cal, year: p[0], month: p[1], day: p[2])
        if let t = time?.split(separator: ":").compactMap({ Int($0) }), t.count == 2 { c.hour = t[0]; c.minute = t[1]; c.timeZone = .current }
        if r.startDateComponents != nil { r.startDateComponents = c }
        r.dueDateComponents = c
        if c.hour != nil, let d = cal.date(from: c) { r.addAlarm(EKAlarm(absoluteDate: d)) }
    }
}
