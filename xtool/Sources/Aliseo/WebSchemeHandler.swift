import Foundation
import WebKit

/// Serve i file della build web inclusa nel bundle tramite uno schema dedicato
/// (`aliseo://app/...`).
///
/// Perche' NON `file://`: un'origine `file://` è "opaca", quindi `fetch()`,
/// `localStorage` e `navigator.geolocation` si comportano in modo incoerente.
/// Uno schema dedicato con handler nativo fornisce un'origine stabile e
/// sicura, restando dentro le API pubbliche di WebKit.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "aliseo"
    static let host = "app"

    private let root: URL

    init(root: URL) {
        self.root = root.standardizedFileURL
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }

        let rawPath = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path

        // HEAD: risponde 200/404 senza corpo. L'app web sonda `app-icon/*.png`
        // (assenti) e non deve generare errori bloccanti.
        if urlSchemeTask.request.httpMethod == "HEAD" {
            let exists = resolve(path: rawPath) != nil
            respond(urlSchemeTask, url: url, status: exists ? 200 : 404, data: Data(), sourcePath: nil)
            return
        }

        // Asset richiesto.
        if let fileURL = resolve(path: rawPath), let data = try? Data(contentsOf: fileURL) {
            respond(urlSchemeTask, url: url, status: 200, data: data, sourcePath: fileURL)
            return
        }

        // Fallback SPA: qualunque rotta non trovata -> index.html (client routing).
        if let index = resolve(path: "/index.html"), let data = try? Data(contentsOf: index) {
            respond(urlSchemeTask, url: url, status: 200, data: data, sourcePath: index)
            return
        }

        urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Nessun lavoro asincrono da annullare: i file sono letti in modo sincrono.
    }

    // MARK: - Helpers

    /// Risolve un path richiesto in un file DENTRO root (protegge dai traversal).
    private func resolve(path: String) -> URL? {
        let decoded = path.removingPercentEncoding ?? path
        let candidate = root.appendingPathComponent(decoded).standardizedFileURL
        guard candidate.path == root.path || candidate.path.hasPrefix(root.path + "/") else {
            return nil
        }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: candidate.path, isDirectory: &isDir), !isDir.boolValue else {
            return nil
        }
        return candidate
    }

    private func respond(_ task: WKURLSchemeTask, url: URL, status: Int, data: Data, sourcePath: URL?) {
        var headers: [String: String] = ["Cache-Control": "no-cache"]
        if let sourcePath {
            headers["Content-Type"] = WebSchemeHandler.mimeType(for: sourcePath.pathExtension)
            headers["Content-Length"] = String(data.count)
        }
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        task.didReceive(response)
        if !data.isEmpty { task.didReceive(data) }
        task.didFinish()
    }

    static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "map": return "application/json; charset=utf-8"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
