import Cocoa
import ServiceManagement

// Opens braindump when you log in, through macOS's own list (System Settings, General, Login Items).
// macOS remembers it, so it can also be switched off there; the page asks again each time it is shown (web/src/settings/login.js).
enum Login {
    static func ask(_ op: String, _ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let me = SMAppService.mainApp
        do {
            switch op {
            case "loginStatus": break
            case "loginSet":
                if b["on"] as? Bool == true { if me.status != .enabled { try me.register() } }
                else if me.status == .enabled || me.status == .requiresApproval { try me.unregister() }
            case "loginSettings": SMAppService.openSystemSettingsLoginItems()
            default: reply(nil, "Unknown"); return
            }
        } catch where me.status == .requiresApproval { // switched off in System Settings: only she can allow it again, there
        } catch { reply(nil, error.localizedDescription); return }
        reply(["state": me.status == .enabled ? "on" : me.status == .requiresApproval ? "blocked" : "off"], nil)
    }
}
