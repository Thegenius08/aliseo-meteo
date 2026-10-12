import Foundation
import UIKit
import UserNotifications

/// Delegate delle notifiche: mostra i banner in primo piano e inoltra il tap
/// alla WebView (che apre la sezione pertinente dell'app).
///
/// `@unchecked Sendable`: l'oggetto non ha stato mutabile; i metodi del
/// delegate possono essere invocati da code di sistema arbitrarie.
final class NotificationCoordinator: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    static let shared = NotificationCoordinator()

    func install() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        WeatherNotifications.registerCategories()
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .list])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let info = response.notification.request.content.userInfo
        let payload: [String: Any] = [
            "id": info["aliseoId"] as? String ?? "",
            "category": info["category"] as? String ?? "",
            "url": info["url"] as? String ?? "",
        ]
        Task { @MainActor in NativeRouter.shared.emit("notificationOpen", payload) }
        completionHandler()
    }
}
