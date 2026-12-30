import Cocoa
import WebKit

// The live artifact in an opened item. Claude doesn't let other pages frame its artifacts, so the app shows the page in
// a view of its own, laid over the place braindump's page keeps free for it (web/src/art/Art.jsx sends that place).
// This view has no access to braindump's data, the calendar or Reminders.
final class Artifacts: NSObject, WKNavigationDelegate, WKUIDelegate {
    static let shared = Artifacts()
    weak var web: WKWebView?
    private var live: WKWebView?
    private var id = 0
    private var page: URL? // the artifact's own address
    private var turn = 0

    // the artifact fills the view: Claude's own bar and notice around it are left out. A sign-in page has no
    // artifact in it and stays as it is.
    private let css = """
    iframe[src*="claudeusercontent.com"]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:10!important}
    body:has(#frame-slot)>header,body:has(#frame-slot)>div:has(+header){display:none!important}
    body:has(#frame-slot)>main{top:0!important;height:100vh!important}
    """

    func ask(_ op: String, _ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        switch op {
        case "art-open":
            guard let s = b["url"] as? String, let u = URL(string: s), u.scheme == "https", claude(u.host), let n = b["id"] as? Int, let web = web else { reply(nil, "Not an artifact"); return }
            close()
            id = n
            page = u
            let conf = WKWebViewConfiguration()
            conf.userContentController.addUserScript(WKUserScript(source: "(()=>{const s=new CSSStyleSheet();s.replaceSync(`\(css)`);document.adoptedStyleSheets=[...document.adoptedStyleSheets,s]})()", injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient)) // its own world, apart from Claude's page
            let v = WKWebView(frame: .zero, configuration: conf)
            v.appearance = NSAppearance(named: .aqua) // braindump is always light
            v.navigationDelegate = self
            v.uiDelegate = self
            v.isHidden = true // until it has loaded, the picture on the page shows
            web.addSubview(v)
            live = v
            place(b)
            v.load(URLRequest(url: u))
            reply(["ok": true], nil)
        case "art-place": place(b); reply(["ok": true], nil)
        case "art-close": close(); reply(["ok": true], nil)
        default: reply(nil, "Unknown")
        }
    }

    func close() {
        turn += 1
        guard let v = live else { return }
        live = nil
        v.navigationDelegate = nil
        v.uiDelegate = nil
        v.stopLoading()
        v.removeFromSuperview()
        if let w = web { w.window?.makeFirstResponder(w) }
    }

    private var ready = false, covered = false
    private func place(_ b: [String: Any]) {
        guard let v = live, let web = web, let x = b["x"] as? Double, let y = b["y"] as? Double, let w = b["w"] as? Double, let h = b["h"] as? Double else { return }
        v.frame = NSRect(x: x, y: web.isFlipped ? y : Double(web.bounds.height) - y - h, width: w, height: h)
        covered = b["covered"] as? Bool ?? false
        show()
    }
    private func show() { live?.isHidden = covered || !ready }

    private func claude(_ h: String?) -> Bool { h == "claude.ai" || h == "claude.site" || h?.hasSuffix(".claude.ai") == true }
    private func signIn(_ h: String?) -> Bool { h == "accounts.google.com" || h == "appleid.apple.com" }

    private func tell(_ d: [String: Any]) {
        guard let j = try? JSONSerialization.data(withJSONObject: d), let s = String(data: j, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.__artTold && window.__artTold(\(s))")
    }

    // ---------- the page ----------
    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { turn += 1 }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { look(w, turn, 0) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { failed(w, e) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { failed(w, e) }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; show(); tell(["id": id, "failed": true]) }
    private func failed(_ w: WKWebView, _ e: Error) {
        let c = (e as NSError).code
        if w !== live || c == NSURLErrorCancelled || c == 102 { return } // 102: a link that went to the browser
        ready = false; show(); tell(["id": id, "failed": true])
    }

    // waits for the artifact itself, shows it, then takes its name and picture for the tile
    private func look(_ w: WKWebView, _ t: Int, _ k: Int) {
        guard w === live, t == turn else { return }
        w.evaluateJavaScript("(()=>{const f=document.querySelector('iframe[src*=\"claudeusercontent.com\"]');return f?(!f.id||f.id!=='frame-content'||f.classList.contains('ready')?2:1):0})()") { r, _ in
            guard w === self.live, t == self.turn else { return }
            let state = r as? Int ?? 0
            if state < 2 && k < 20 {
                if k == 8 && state == 0 { self.ready = true; self.show(); self.tell(["id": self.id, "shown": true]) } // a sign-in or "not found" page
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.look(w, t, k + 1) }
                return
            }
            self.ready = true; self.show(); self.tell(["id": self.id, "shown": true])
            if state == 0 {
                // a private artifact: wait while she signs in, then go back to it (the sign-in is kept by the app)
                if let p = w.url?.path, p == "/new" || p == "/recents", let u = self.page { w.load(URLRequest(url: u)); return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.look(w, t, 20) }
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { self.picture(w, t) }
        }
    }
    private func picture(_ w: WKWebView, _ t: Int) {
        guard w === live, t == turn, !w.isHidden, claude(w.url?.host) else { return }
        let c = WKSnapshotConfiguration(); c.snapshotWidth = 700
        w.takeSnapshot(with: c) { img, _ in
            guard w === self.live, t == self.turn, let tiff = img?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let jpg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.82]) else { return }
            self.tell(["id": self.id, "title": w.title ?? "", "picture": jpg.base64EncodedString()])
        }
    }

    // links inside the artifact open in the default browser; Claude and its sign-in stay here
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, a.targetFrame?.isMainFrame == true else { decisionHandler(.allow); return }
        if claude(u.host) || signIn(u.host) || u.absoluteString == "about:blank" { decisionHandler(.allow); return }
        if u.scheme == "https" || u.scheme == "http" { NSWorkspace.shared.open(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme == "https" || u.scheme == "http" { NSWorkspace.shared.open(u) }
        return nil
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel(); panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.begin { completionHandler($0 == .OK ? panel.urls : nil) }
    }
}
