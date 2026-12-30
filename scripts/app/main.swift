import Cocoa
import WebKit

// date and time fields follow the app's language, and the Mac's is US English: Slovenian gives 26. 12. 2026 and 15:30
// (for this app only, and it has to be set before anything else starts)
var launch = UserDefaults.standard.volatileDomain(forName: UserDefaults.argumentDomain)
launch["AppleLanguages"] = ["sl-SI"]; launch["AppleLocale"] = "sl_SI"
UserDefaults.standard.setVolatileDomain(launch, forName: UserDefaults.argumentDomain)

// braindump app: starts the server if it isn't running, then shows braindump in its own window.
// (a test copy of the app can use another port, set as BraindumpPort in its Info.plist)
let port = Bundle.main.object(forInfoDictionaryKey: "BraindumpPort") as? Int ?? 4173
let url = URL(string: "http://braindump.localhost:\(port)")!
let project = Bundle.main.bundleURL.deletingLastPathComponent().path

func serverUp() -> Bool {
    var req = URLRequest(url: URL(string: "http://127.0.0.1:\(port)")!)
    req.timeoutInterval = 1
    var ok = false
    let sem = DispatchSemaphore(value: 0)
    URLSession.shared.dataTask(with: req) { _, resp, _ in ok = resp != nil; sem.signal() }.resume()
    _ = sem.wait(timeout: .now() + 1.5)
    return ok
}

class Delegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?
    var awake: NSObjectProtocol?
    let calendar = CalendarBridge(host: url.host!)

    // before the app has started, so a click on a banner that opens it is not lost
    func applicationWillFinishLaunching(_ n: Notification) { Notices.shared.start(); WidgetHost.restart(); WidgetHost.watch(); WorkFeed.start() }

    func applicationDidFinishLaunching(_ n: Notification) {
        let conf = WKWebViewConfiguration()
        conf.userContentController.addScriptMessageHandler(calendar, contentWorld: .page, name: "calendar")
        // macOS must not slow the page down while the window is hidden: the widget and the banners are kept up to date from it
        conf.preferences.inactiveSchedulingPolicy = .none
        web = WKWebView(frame: .zero, configuration: conf)
        calendar.web = web
        Notices.shared.web = web
        Artifacts.shared.web = web
        awake = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Keeps the widget and banners up to date")
        web.uiDelegate = self
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = true
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "braindump"
        window.contentView = web
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("braindump-main")
        window.makeKeyAndOrderFront(nil)
        buildMenu()
        NSApp.activate(ignoringOtherApps: true)

        DispatchQueue.global().async {
            var started = false
            if !serverUp() {
                let p = Process()
                p.executableURL = URL(fileURLWithPath: "/bin/zsh")
                p.arguments = ["-lc", "cd '\(project)' && mkdir -p data && exec node server.js >> data/server.log 2>&1"]
                try? p.run()
                self.server = p
                started = true
            }
            var up = !started
            for _ in 0..<60 where !up { Thread.sleep(forTimeInterval: 0.5); up = serverUp() }
            DispatchQueue.main.async {
                if up { self.web.load(URLRequest(url: url)) }
                else {
                    let a = NSAlert(); a.messageText = "braindump did not start"
                    a.informativeText = "See data/server.log in the project folder."; a.runModal()
                    NSApp.terminate(nil)
                }
            }
        }
    }

    // the close button only hides braindump (she asked, 29 Dec 2026): it keeps running for the widget and the banners,
    // and the Dock, the widget or a banner brings it back as it was. Quit braindump (Cmd Q) really closes it.
    func windowShouldClose(_ w: NSWindow) -> Bool { NSApp.hide(nil); return false }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
    func applicationWillTerminate(_ n: Notification) { server?.terminate() }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows f: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil); return true
    }

    // links to other sites open in the default browser
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = a.request.url, a.navigationType == .linkActivated, u.host != url.host, u.scheme?.hasPrefix("http") == true {
            NSWorkspace.shared.open(u); decisionHandler(.cancel)
        } else { decisionHandler(.allow) }
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { NSWorkspace.shared.open(u) }
        return nil
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel(); panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.begin { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { Notices.shared.pageGone(); Artifacts.shared.close() }

    @objc func reload() { web.reload() }

    func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [(String, Selector, String)]) {
            let item = NSMenuItem(); main.addItem(item)
            let m = NSMenu(title: title); item.submenu = m
            for (t, s, k) in items { m.addItem(NSMenuItem(title: t, action: s, keyEquivalent: k)) }
        }
        add("braindump", [("Quit braindump", #selector(NSApplication.terminate(_:)), "q")])
        add("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"),
                     ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"),
                     ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        add("View", [("Reload", #selector(reload), "r")])
        add("Window", [("Close", #selector(NSWindow.performClose(_:)), "w"), ("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m")])
        NSApp.mainMenu = main
    }
}

if CommandLine.arguments.contains("--redraw-widget") { WorkFeed.check(); WidgetHost.restart(); RunLoop.main.run(until: Date() + 3); exit(0) } // after a build (build.sh)

let app = NSApplication.shared
let delegate = Delegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
