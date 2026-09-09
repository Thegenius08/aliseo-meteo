using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Threading;

namespace MeteoConsensus
{
    class Launcher
    {
        private static HttpListener _listener;
        private static string _webDir;
        private static readonly string _port = "4173";

        static void Main(string[] args)
        {
            Console.Title = "MeteoConsensus Launcher by Fvma";

            // Print beautiful custom ASCII logo
            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine(@"  __  __      _                ____                                                  ");
            Console.WriteLine(@" |  \/  | ___| |_ ___  ___    / ___|___  _ __  ___  ___ _ __  ___ _   _ ___          ");
            Console.WriteLine(@" | |\/| |/ _ \ __/ _ \/ _ \  | |   / _ \| '_ \/ __|/ _ \ '_ \/ __| | | / __|         ");
            Console.WriteLine(@" | |  | |  __/ ||  __/ (_) | | |__| (_) | | | \__ \  __/ | | \__ \ |_| \__ \         ");
            Console.WriteLine(@" |_|  |_|\___|\__\___|\___/   \____\___/|_| |_|___/\___|_| |_|___/\__,_|___/         ");
            Console.ForegroundColor = ConsoleColor.Magenta;
            Console.WriteLine(@"                                                          by Fvma                    ");
            Console.WriteLine();
            Console.ResetColor();

            // Locate dist directory relative to executable
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _webDir = Path.Combine(baseDir, "dist");

            if (!Directory.Exists(_webDir))
            {
                // Fallback to checking parent folder if running inside a build folder
                _webDir = Path.Combine(Directory.GetParent(baseDir).FullName, "dist");
                if (!Directory.Exists(_webDir))
                {
                    _webDir = Path.Combine(Directory.GetParent(baseDir).Parent.FullName, "dist");
                }
            }

            if (!Directory.Exists(_webDir))
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("Errore: Cartella 'dist' non trovata!");
                Console.WriteLine("Assicurati di aver compilato il progetto con 'npm run build' prima di lanciare l'applicazione.");
                Console.WriteLine("Premere un tasto per uscire...");
                Console.ReadKey();
                return;
            }

            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("[INFO] Cartella web agganciata correttamente: " + _webDir);
            Console.ResetColor();

            try
            {
                _listener = new HttpListener();
                _listener.Prefixes.Add(string.Format("http://localhost:{0}/", _port));
                _listener.Prefixes.Add(string.Format("http://127.0.0.1:{0}/", _port));
                _listener.Start();

                Console.ForegroundColor = ConsoleColor.Yellow;
                Console.WriteLine("[OK] Server statico locale avviato con successo.");
                Console.WriteLine("[INFO] In ascolto su: http://localhost:" + _port + "/");
                Console.ResetColor();

                // Open browser in background thread
                ThreadPool.QueueUserWorkItem(o =>
                {
                    Thread.Sleep(500); // Give listener brief time to settle
                    OpenBrowser("http://localhost:" + _port + "/");
                });

                // Listen for incoming HTTP requests on a background thread pool
                ThreadPool.QueueUserWorkItem(o =>
                {
                    try
                    {
                        while (_listener.IsListening)
                        {
                            var context = _listener.GetContext();
                            ThreadPool.QueueUserWorkItem(c => ProcessRequest((HttpListenerContext)c), context);
                        }
                    }
                    catch { }
                });

                Console.WriteLine();
                Console.ForegroundColor = ConsoleColor.White;
                Console.WriteLine("==========================================================================");
                Console.WriteLine(" MeteoConsensus di Fvma e' ora attivo nel tuo browser.");
                Console.WriteLine(" Per fermare il server e chiudere l'applicazione, premi INVIO in questo terminale...");
                Console.WriteLine("==========================================================================");
                Console.ResetColor();

                Console.ReadLine();
            }
            catch (Exception ex)
            {
                Console.ForegroundColor = ConsoleColor.Red;
                Console.WriteLine("Errore fatale all'avvio del server: " + ex.Message);
                Console.WriteLine("Premi un tasto per uscire...");
                Console.ReadKey();
            }
            finally
            {
                if (_listener != null && _listener.IsListening)
                {
                    _listener.Stop();
                    _listener.Close();
                }
            }
        }

        private static void ProcessRequest(HttpListenerContext context)
        {
            var request = context.Request;
            var response = context.Response;

            try
            {
                string urlPath = request.Url.LocalPath;
                if (urlPath == "/") urlPath = "/index.html";

                string filePath = Path.Combine(_webDir, urlPath.Substring(1).Replace('/', Path.DirectorySeparatorChar));

                if (!File.Exists(filePath))
                {
                    // Fallback to index.html for Single Page Application routing if file not found
                    filePath = Path.Combine(_webDir, "index.html");
                }

                byte[] buffer = File.ReadAllBytes(filePath);

                response.ContentLength64 = buffer.Length;
                response.ContentType = GetMimeType(Path.GetExtension(filePath));
                response.Headers.Add("Access-Control-Allow-Origin", "*");
                response.OutputStream.Write(buffer, 0, buffer.Length);
            }
            catch (Exception)
            {
                response.StatusCode = (int)HttpStatusCode.InternalServerError;
            }
            finally
            {
                try { response.OutputStream.Close(); } catch { }
            }
        }

        private static string GetMimeType(string extension)
        {
            switch (extension.ToLower())
            {
                case ".html":
                case ".htm":
                    return "text/html; charset=utf-8";
                case ".css":
                    return "text/css; charset=utf-8";
                case ".js":
                    return "application/javascript; charset=utf-8";
                case ".json":
                    return "application/json; charset=utf-8";
                case ".png":
                    return "image/png";
                case ".jpg":
                case ".jpeg":
                    return "image/jpeg";
                case ".gif":
                    return "image/gif";
                case ".svg":
                    return "image/svg+xml";
                case ".ico":
                    return "image/x-icon";
                case ".woff":
                    return "font/woff";
                case ".woff2":
                    return "font/woff2";
                default:
                    return "application/octet-stream";
            }
        }

        private static void OpenBrowser(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo("cmd", string.Format("/c start {0}", url.Replace("&", "^&"))) { CreateNoWindow = true });
            }
            catch (Exception)
            {
                try
                {
                    Process.Start(url);
                }
                catch { }
            }
        }
    }
}
