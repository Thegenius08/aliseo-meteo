import Foundation

/// Shim JavaScript iniettato nella WebView prima del caricamento.
///
/// Espone `window.AliseoNative` (API a Promise con metodi consentiti) e i
/// callback `window.__aliseoNativeResolve` / `window.onAliseoNative`.
///
/// La parte React rileva la presenza di `window.AliseoNative`; sul web/PWA il
/// ponte NON esiste e i moduli JS degradano senza errori.
enum NativeShim {
    static let handlerName = "aliseo"

    static let source = """
    (function () {
      if (window.AliseoNative) return;
      var PENDING = {};
      var seq = 0;

      window.__aliseoNativeResolve = function (msg) {
        var p = PENDING[msg.id];
        if (!p) return;
        delete PENDING[msg.id];
        if (msg.error) { p.reject(new Error(msg.error)); } else { p.resolve(msg.result || {}); }
      };

      window.AliseoNative = {
        isAvailable: true,
        platform: 'ios',
        call: function (method, params) {
          return new Promise(function (resolve, reject) {
            seq += 1;
            var id = 'r' + seq;
            PENDING[id] = { resolve: resolve, reject: reject };
            try {
              window.webkit.messageHandlers.\(handlerName).postMessage({
                id: id, method: method, params: params || {}
              });
            } catch (e) {
              delete PENDING[id];
              reject(e);
            }
          });
        }
      };
    })();
    """
}
