import Foundation

#if canImport(ActivityKit)
import ActivityKit

/// Attributi dell'eventuale Live Activity meteo. Definiti qui e condivisibili
/// con l'estensione WidgetKit quando verrà inclusa nel bundle.
struct WeatherActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var headline: String
        var detail: String
        var symbol: String
        var updatedAt: Date
    }
    var locationName: String
    var category: String
}
#endif

/// Controller Live Activity (Dynamic Island / Lock Screen).
///
/// Una Live Activity richiede OBBLIGATORIAMENTE un'estensione WidgetKit
/// (`com.apple.widgetkit-extension`) inclusa e firmata nel bundle. Finché
/// l'estensione non è pacchettizzabile/firmabile con la toolchain disponibile,
/// il controller resta onesto: `supported = false` e i metodi sono no-op.
/// L'API è già pronta: basta impostare `widgetExtensionBundled = true` quando
/// l'estensione sarà inclusa (vedi docs/IOS-XTOOL.md).
enum LiveActivityController {
    static let widgetExtensionBundled = false

    static func isSupported() -> Bool {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
            return widgetExtensionBundled && ActivityAuthorizationInfo().areActivitiesEnabled
        }
        #endif
        return false
    }

    static func status() -> [String: Any] {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
            let enabled = ActivityAuthorizationInfo().areActivitiesEnabled
            let active = !Activity<WeatherActivityAttributes>.activities.isEmpty
            return [
                "supported": isSupported(),
                "systemEnabled": enabled,
                "extensionBundled": widgetExtensionBundled,
                "active": active,
                "reason": widgetExtensionBundled ? "" : "widget_extension_not_bundled",
            ]
        }
        #endif
        return [
            "supported": false,
            "systemEnabled": false,
            "extensionBundled": false,
            "active": false,
            "reason": "activitykit_unavailable",
        ]
    }

    static func handle(method: String, params: [String: Any], completion: @escaping ([String: Any]) -> Void) {
        let key = method.hasSuffix("start") ? "started" : (method.hasSuffix("update") ? "updated" : "ended")
        guard isSupported() else {
            completion([key: false, "reason": "widget_extension_not_bundled"])
            return
        }
        // Pronto per l'implementazione reale una volta inclusa l'estensione.
        completion([key: false, "reason": "not_implemented"])
    }
}
