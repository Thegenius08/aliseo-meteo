import Foundation
import UIKit
import WebKit

/// Ponte sicuro WebView -> nativo.
///
/// Riceve SOLO messaggi strutturati `{ id, method, params }` e li dispatcha su
/// un **elenco esplicito di metodi consentiti**. Nessuna funzione nativa
/// arbitraria è esposta, nessun accesso al file system, nessuna eval di codice
/// fornito dal web. Ogni risposta torna via `window.__aliseoNativeResolve`.
/// `@unchecked Sendable`: nessuno stato mutabile; la `webView` è weak e usata
/// solo sul main thread in `reply`.
final class NativeBridge: NSObject, WKScriptMessageHandler, @unchecked Sendable {
    static func encode(_ obj: Any) -> String {
        guard JSONSerialization.isValidJSONObject(obj),
              let data = try? JSONSerialization.data(withJSONObject: obj),
              let string = String(data: data, encoding: .utf8) else { return "null" }
        return string
    }

    /// Unico insieme di metodi autorizzati (allowlist).
    static let allowedMethods: Set<String> = [
        "native.getInfo",
        "notifications.getStatus",
        "notifications.requestPermission",
        "notifications.schedule",
        "notifications.cancelAll",
        "notifications.openSettings",
        "liveActivity.getStatus",
        "liveActivity.start",
        "liveActivity.update",
        "liveActivity.end",
    ]

    private weak var webView: WKWebView?

    init(webView: WKWebView) {
        self.webView = webView
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard message.name == NativeShim.handlerName,
              let body = message.body as? [String: Any],
              let id = body["id"] as? String,
              let method = body["method"] as? String else { return }

        let params = body["params"] as? [String: Any] ?? [:]

        guard NativeBridge.allowedMethods.contains(method) else {
            reply(id: id, result: nil, error: "method_not_allowed")
            return
        }

        switch method {
        case "native.getInfo":
            reply(id: id, result: NativeBridge.info(), error: nil)

        case "notifications.getStatus":
            Task {
                let status = await WeatherNotifications.authorizationStatus()
                self.reply(id: id, result: ["available": true, "authorization": status], error: nil)
            }

        case "notifications.requestPermission":
            Task {
                let status = await WeatherNotifications.requestAuthorization()
                self.reply(id: id, result: ["authorization": status], error: nil)
            }

        case "notifications.schedule":
            let eventsJSON = NativeBridge.encode(params["events"] as? [[String: Any]] ?? [])
            Task {
                let (count, error) = await WeatherNotifications.schedule(eventsJSON: eventsJSON)
                self.reply(id: id, result: ["scheduled": count], error: error)
            }

        case "notifications.cancelAll":
            Task {
                await WeatherNotifications.cancelAll()
                self.reply(id: id, result: ["cancelled": true], error: nil)
            }

        case "notifications.openSettings":
            WeatherNotifications.openSystemSettings()
            reply(id: id, result: ["opened": true], error: nil)

        case "liveActivity.getStatus":
            reply(id: id, result: LiveActivityController.status(), error: nil)

        case "liveActivity.start", "liveActivity.update", "liveActivity.end":
            LiveActivityController.handle(method: method, params: params) { result in
                self.reply(id: id, result: result, error: nil)
            }

        default:
            reply(id: id, result: nil, error: "method_not_allowed")
        }
    }

    static func info() -> [String: Any] {
        [
            "platform": "ios",
            "systemVersion": UIDevice.current.systemVersion,
            "model": UIDevice.current.model,
            "notificationsAvailable": true,
            "liveActivitySupported": LiveActivityController.isSupported(),
        ]
    }

    private func reply(id: String, result: [String: Any]?, error: String?) {
        var payload: [String: Any] = ["id": id]
        if let result { payload["result"] = result }
        if let error { payload["error"] = error }
        let json = NativeBridge.encode(payload)
        DispatchQueue.main.async { [weak webView] in
            webView?.evaluateJavaScript("window.__aliseoNativeResolve && window.__aliseoNativeResolve(\(json));")
        }
    }
}
