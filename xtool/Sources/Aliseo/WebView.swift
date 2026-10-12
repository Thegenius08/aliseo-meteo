import SwiftUI
import WebKit

/// WKWebView che carica la build web locale (Resources/web) tramite lo schema
/// `aliseo://`. Il file web è incluso nel bundle: l'app funziona OFFLINE senza
/// dipendere da un server esterno (le API meteo restano online come nel web).
///
/// Integra il ponte nativo (NativeBridge) e lo shim JavaScript (NativeShim),
/// così la parte React può usare notifiche e (in futuro) Live Activity.
struct WebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        // Shim `window.AliseoNative` prima di qualunque script della pagina.
        config.userContentController.addUserScript(
            WKUserScript(
                source: NativeShim.source,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
        )

        // Root dei file web inclusi via SwiftPM (.copy("Resources/web")).
        let webRoot = Bundle.module.resourceURL?.appendingPathComponent("web")
            ?? Bundle.main.resourceURL?.appendingPathComponent("web")
            ?? Bundle.main.bundleURL
        config.setURLSchemeHandler(WebSchemeHandler(root: webRoot), forURLScheme: WebSchemeHandler.scheme)

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        let bg = UIColor(red: 0.02, green: 0.05, blue: 0.10, alpha: 1)
        webView.backgroundColor = bg
        webView.scrollView.backgroundColor = bg

        // Ponte nativo: handler con allowlist (vedi NativeBridge).
        config.userContentController.add(NativeBridge(webView: webView), name: NativeShim.handlerName)

        // Instrada gli eventi nativi (tap notifica) verso la WebView corrente.
        Task { @MainActor in NativeRouter.shared.webView = webView }

        if let url = URL(string: "\(WebSchemeHandler.scheme)://\(WebSchemeHandler.host)/index.html") {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: NativeShim.handlerName)
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        // I delegate di WebKit sono @MainActor: allineati per evitare
        // "nearly matches" e garantire l'accesso corretto alla UI.
        /// Link http/https attivati dall'utente -> Safari (attribuzioni, privacy).
        /// Le `fetch()` verso le API meteo NON passano da qui.
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            if let url = navigationAction.request.url,
               let scheme = url.scheme?.lowercased(),
               scheme == "http" || scheme == "https",
               navigationAction.navigationType == .linkActivated || navigationAction.targetFrame == nil {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        /// Ripristina l'app se il processo web viene terminato dal sistema (memoria).
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.reload()
        }

        /// Conserva i messaggi informativi dell'app (es. guida GPS) come alert nativo.
        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping () -> Void
        ) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            if let vc = webView.window?.rootViewController {
                vc.present(alert, animated: true)
            } else {
                completionHandler()
            }
        }
    }
}
