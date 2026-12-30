import SwiftUI
import WidgetKit

// The widget itself, for the desktop and Notification Centre. macOS runs it apart from the app; it only reads the shared list, and is only for looking (she asked, 28 Dec 2026).
struct Entry: TimelineEntry { let date: Date, items: [WItem] }

struct Provider: TimelineProvider {
    func placeholder(in c: Context) -> Entry { Entry(date: .now, items: []) }
    func getSnapshot(in c: Context, completion: @escaping (Entry) -> Void) { completion(entry(.now, Shared.items())) }
    // it changes by itself when an event ends and at midnight; anything else reaches it through the app
    func getTimeline(in c: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let now = Date(), all = Shared.items(), until = greg.date(byAdding: .day, value: 3, to: now)!
        let nights = (1...3).map { greg.date(byAdding: .day, value: $0, to: greg.startOfDay(for: now))! }
        let ends = all.compactMap { $0.kind == "event" ? $0.end.map { Date(timeIntervalSince1970: $0 / 1000) } : nil }
        let times = Set(nights + ends).filter { $0 > now && $0 < until }.sorted().prefix(40)
        // and it reads the lists again by itself every half hour, whatever the app does
        completion(Timeline(entries: ([now] + times).map { entry($0, all) }, policy: .after(now.addingTimeInterval(30 * 60))))
    }
    private func entry(_ d: Date, _ all: [WItem]) -> Entry { Entry(date: d, items: coming(all, at: d)) }
}

struct EntryView: View {
    let entry: Entry
    @Environment(\.widgetRenderingMode) private var mode
    var body: some View {
        GeometryReader { g in
            WidgetFace(items: entry.items, now: entry.date, size: g.size, faded: mode != .fullColor)
        }.containerBackground(.white, for: .widget)
    }
}

struct ComingUp: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "coming", provider: Provider()) { EntryView(entry: $0) }
            .configurationDisplayName("braindump").description("Your next days")
            .supportedFamilies([.systemMedium, .systemLarge]).contentMarginsDisabled()
    }
}

@main struct Widgets: WidgetBundle { var body: some Widget { ComingUp() } }
