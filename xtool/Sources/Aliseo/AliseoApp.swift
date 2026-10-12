import SwiftUI

/// Punto d'ingresso dell'app iOS (SwiftPM library target collegato da xtool).
/// Ospita il contenuto web MeteoConsensus/Aliseo in una WKWebView a tutto schermo
/// e installa il delegate delle notifiche locali.
@main
struct AliseoApp: App {
    init() {
        NotificationCoordinator.shared.install()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
        }
    }
}
