import WebKit

/// Router degli eventi nativo -> web. La WKWebView si registra qui; le
/// funzionalità native (es. tap su notifica) chiamano `emit` per notificare
/// la parte React tramite `window.onAliseoNative` (vedi NativeShim).
@MainActor
final class NativeRouter {
    static let shared = NativeRouter()
    weak var webView: WKWebView?
    private init() {}

    func emit(_ event: String, _ payload: [String: Any]) {
        guard let webView else { return }
        let json = NativeBridge.encode(["event": event, "payload": payload])
        webView.evaluateJavaScript("window.onAliseoNative && window.onAliseoNative(\(json));")
    }
}
