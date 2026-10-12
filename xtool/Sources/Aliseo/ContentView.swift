import SwiftUI

/// Contenitore principale: la WKWebView occupa tutto lo schermo (safe area
/// rispettata dal CSS dell'app web, che usa env(safe-area-inset-*)).
struct ContentView: View {
    var body: some View {
        WebView()
            .ignoresSafeArea(.container, edges: .all)
            .background(Color(red: 0.02, green: 0.05, blue: 0.10))
    }
}
