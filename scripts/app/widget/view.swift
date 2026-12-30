import SwiftUI
import AppKit

// How the widget looks: a shape per day like the week on Home (web/src/home/DayShape.jsx), with that day's rows beside it.
enum Look {
    static let ink = hex("#1d1d1b"), muted = hex("#6b6b65"), tick = hex("#8a8a82")
    static let shapeW: CGFloat = 52, pad: CGFloat = 12, right: CGFloat = 16, gap: CGFloat = 12, between: CGFloat = 10, icon: CGFloat = 16, iconGap: CGFloat = 10, dot: CGFloat = 8, dotGap: CGFloat = 8, timeGap: CGFloat = 10
    // Monday first, from the design tokens; today is the stronger pink
    static let days = ["#fff3b8", "#d5e8f5", "#cde8ea", "#dce8d9", "#faddbf", "#e6d9f5", "#fbdde7"], today = "#f7b8cb"
    static let names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    static func hex(_ s: String) -> Color {
        let n = Int(s.dropFirst(), radix: 16) ?? 0
        return Color(.sRGB, red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
    }
}

/* ---------- days ---------- */
let greg = Calendar(identifier: .gregorian)
func dayKey(_ d: Date) -> String { let c = greg.dateComponents([.year, .month, .day], from: d); return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!) }
func dayDate(_ k: String) -> Date { let p = k.split(separator: "-").compactMap { Int($0) }; return p.count == 3 ? greg.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) ?? Date() : Date() }
func weekday(_ d: Date) -> Int { (greg.component(.weekday, from: d) + 5) % 7 }

// what is still to come at this moment: past days and events that ended are gone
func coming(_ all: [WItem], at now: Date) -> [WItem] {
    let today = dayKey(now)
    return all.filter { i in
        if i.day < today { return false }
        if i.kind == "event", i.day == today, let e = i.end, e / 1000 <= now.timeIntervalSince1970 { return false }
        return true
    }
}

/* ---------- what fits: whole names, on as many lines as they need ---------- */
struct WRow: Hashable { var item: WItem, height: CGFloat }
struct WDay: Hashable { var key: String, rows: [WRow]; var height: CGFloat { max(56, rows.reduce(0) { $0 + $1.height }) } }
let rowFont = NSFont.systemFont(ofSize: 14)
func wide(_ s: String, _ f: NSFont) -> CGFloat { ceil((s as NSString).size(withAttributes: [.font: f]).width) }
func fit(_ items: [WItem], in size: CGSize) -> [WDay] {
    let room = size.height - Look.pad * 2
    let text = size.width - Look.pad - Look.right - Look.shapeW - Look.gap - Look.icon - Look.iconGap
    var out: [WDay] = [], used: CGFloat = 0
    for i in items {
        let w = text - (i.time.isEmpty ? 0 : wide(i.time, .monospacedDigitSystemFont(ofSize: 14, weight: .regular)) + Look.timeGap) - (i.dot == nil ? 0 : Look.dot + Look.dotGap)
        let tall = (i.name as NSString).boundingRect(with: CGSize(width: w - 2, height: 1000), options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: [.font: rowFont]).height
        let row = WRow(item: i, height: max(1, (tall / 17).rounded()) * 18 + 10)
        if var d = out.last, d.key == i.day {
            let was = d.height; d.rows.append(row)
            if used - was + d.height > room { break }
            used += d.height - was; out[out.count - 1] = d
        } else {
            let d = WDay(key: i.day, rows: [row]), more = d.height + (out.isEmpty ? 0 : Look.between)
            if used + more > room, !out.isEmpty { break }
            used += more; out.append(d)
        }
    }
    return out
}

/* ---------- the widget ---------- */
struct WidgetFace: View {
    let items: [WItem], now: Date, size: CGSize
    var faded = false // macOS draws the widget in one colour: when a window is in front, or with tinted widgets
    private var ink: Color { faded ? .primary : Look.ink }
    private var muted: Color { faded ? .secondary : Look.muted }

    var body: some View {
        // the days stretch until they fill the widget, like the week on Home; their rows move apart a little and stay in the middle
        let days = fit(items, in: size), n = CGFloat(max(1, days.count))
        let more = max(0, size.height - Look.pad * 2 - Look.between * (n - 1) - days.reduce(0) { $0 + $1.height }) / n
        VStack(alignment: .leading, spacing: Look.between) {
            if days.isEmpty { Text("Nothing coming up").font(.system(size: 14)).foregroundStyle(muted).frame(maxWidth: .infinity, maxHeight: .infinity) }
            ForEach(days, id: \.key) { d in
                let tall = d.height + more, spare = tall - d.rows.reduce(0) { $0 + $1.height }
                HStack(spacing: Look.gap) {
                    day(d, tall)
                    VStack(spacing: min(8, spare / CGFloat(d.rows.count))) { ForEach(d.rows, id: \.self) { row($0) } }
                }.frame(height: tall)
            }
        }
        .padding(.leading, Look.pad).padding(.trailing, Look.right).padding(.vertical, Look.pad)
        .frame(width: size.width, height: size.height, alignment: .topLeading)
    }

    private func day(_ d: WDay, _ tall: CGFloat) -> some View {
        let date = dayDate(d.key), n = weekday(date), today = d.key == dayKey(now)
        return ZStack {
            DayShape(day: n).fill(faded ? Color.primary.opacity(today ? 0.34 : 0.2) : Look.hex(today ? Look.today : Look.days[n]))
            VStack(spacing: 0) {
                Text(Look.names[n]).font(.system(size: 14, weight: .semibold)).frame(height: 18)
                Text("\(greg.component(.day, from: date))").font(.system(size: 13)).frame(height: 16)
            }.foregroundStyle(ink).padding(.bottom, n == 3 ? 8 : 0) // the bubble's tail
        }.frame(width: Look.shapeW, height: tall)
    }

    private func row(_ r: WRow) -> some View {
        let i = r.item
        return HStack(alignment: .top, spacing: 0) {
            mark(i).padding(.trailing, Look.iconGap)
            (Text(String(i.name.dropLast(i.title.count))).foregroundStyle(muted) + Text(i.title).foregroundStyle(ink)).font(.system(size: 14)).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
            if !i.time.isEmpty { Text(i.time).font(.system(size: 14).monospacedDigit()).foregroundStyle(muted).fixedSize().padding(.leading, Look.timeGap) }
            if let c = i.dot { Circle().fill(faded ? Color.primary : Look.hex(c)).frame(width: Look.dot, height: Look.dot).padding(.top, 5).padding(.leading, Look.dotGap) }
        }.padding(.top, 5).frame(height: r.height, alignment: .top)
    }

    @ViewBuilder private func mark(_ i: WItem) -> some View {
        if i.kind == "task" {
            Circle().strokeBorder(faded ? Color.primary.opacity(0.7) : Look.tick, lineWidth: 1.5).frame(width: Look.icon, height: Look.icon).padding(.top, 1)
        } else if i.kind == "event" || i.kind == "work", let img = Icons.get(i.icon ?? "calendar") {
            Image(nsImage: img).renderingMode(.template).resizable().frame(width: Look.icon, height: Look.icon).foregroundStyle(faded ? .primary : Look.hex(i.color ?? "#6b6b65")).padding(.top, 1)
        } else {
            Flower().fill(faded ? Color.primary.opacity(0.7) : Look.hex(i.color ?? "#f7b8cb")).frame(width: Look.icon, height: Look.icon).padding(.top, 1)
        }
    }
}

// the same Lucide drawings as in the app, copied into the widget by build.sh
enum Icons {
    static func get(_ name: String) -> NSImage? {
        guard let u = Bundle.main.url(forResource: name, withExtension: "svg", subdirectory: "icons"), let svg = NSImage(contentsOf: u),
              let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 64, pixelsHigh: 64, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        svg.draw(in: NSRect(x: 0, y: 0, width: 64, height: 64)); NSGraphicsContext.restoreGraphicsState()
        rep.size = NSSize(width: 16, height: 16)
        let out = NSImage(size: rep.size); out.addRepresentation(rep); out.isTemplate = true
        return out
    }
}
