import Foundation
import UIKit
import UserNotifications

/// Notifiche LOCALI iOS.
///
/// La logica meteo (QUALI eventi avvisare) vive nel JS: qui arriva già una
/// lista di eventi `{ id, category, title, body, triggerAt, url }`. Swift si
/// occupa solo di programmarli con `UNUserNotificationCenter`, evitando
/// duplicati/obsoleti. Non esiste alcun monitoraggio in background: gli avvisi
/// vengono (ri)programmati quando l'app è in uso e carica nuove previsioni.
///
/// Usa le API async di UserNotifications per evitare catture non-Sendable.
enum WeatherNotifications {
    /// Prefisso degli identificativi: permette di rimuovere SOLO i nostri
    /// avvisi senza toccare eventuali altre notifiche.
    static let identifierPrefix = "aliseo."
    static let categoryIdentifier = "aliseo.weather"

    static func registerCategories() {
        let open = UNNotificationAction(identifier: "aliseo.open", title: "Apri Aliseo", options: [.foreground])
        let category = UNNotificationCategory(
            identifier: categoryIdentifier,
            actions: [open],
            intentIdentifiers: [],
            options: []
        )
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    static func authorizationStatusString(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .notDetermined: return "notDetermined"
        case .denied: return "denied"
        case .authorized: return "authorized"
        case .provisional: return "provisional"
        case .ephemeral: return "ephemeral"
        @unknown default: return "unknown"
        }
    }

    static func authorizationStatus() async -> String {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return authorizationStatusString(settings.authorizationStatus)
    }

    static func requestAuthorization() async -> String {
        let center = UNUserNotificationCenter.current()
        _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        return await authorizationStatus()
    }

    static func cancelAll() async {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let ids = pending.map(\.identifier).filter { $0.hasPrefix(identifierPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: ids)
    }

    /// Programma un set di eventi. Prima rimuove i nostri pending (evita
    /// duplicati e avvisi non più pertinenti), poi aggiunge i nuovi.
    /// Riceve il set come JSON (tipo Sendable) per evitare data race.
    static func schedule(eventsJSON: String) async -> (Int, String?) {
        let events: [[String: Any]]
        if let data = eventsJSON.data(using: .utf8),
           let parsed = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
            events = parsed
        } else {
            events = []
        }

        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let stale = pending.map(\.identifier).filter { $0.hasPrefix(identifierPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: stale)

        let now = Date()
        var added = 0
        var lastError: String?

        for event in events {
            guard let id = event["id"] as? String, id.hasPrefix(identifierPrefix),
                  let title = event["title"] as? String,
                  let fireDate = parseDate(event["triggerAt"]),
                  fireDate > now else { continue }

            let content = UNMutableNotificationContent()
            content.title = title
            content.body = event["body"] as? String ?? ""
            content.sound = .default
            content.categoryIdentifier = categoryIdentifier
            content.threadIdentifier = event["category"] as? String ?? "weather"
            content.userInfo = [
                "aliseoId": id,
                "category": event["category"] as? String ?? "",
                "url": event["url"] as? String ?? "",
            ]

            let comps = Calendar.current.dateComponents(
                [.year, .month, .day, .hour, .minute], from: fireDate
            )
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)

            do {
                try await center.add(request)
                added += 1
            } catch {
                lastError = error.localizedDescription
            }
        }
        return (added, lastError)
    }

    static func openSystemSettings() {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
        }
    }

    /// Accetta ISO-8601 (con o senza frazioni) oppure epoch in millisecondi.
    static func parseDate(_ value: Any?) -> Date? {
        if let string = value as? String {
            let iso = ISO8601DateFormatter()
            iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = iso.date(from: string) { return date }
            iso.formatOptions = [.withInternetDateTime]
            return iso.date(from: string)
        }
        if let ms = value as? Double { return Date(timeIntervalSince1970: ms / 1000) }
        if let ms = value as? Int { return Date(timeIntervalSince1970: Double(ms) / 1000) }
        return nil
    }
}
