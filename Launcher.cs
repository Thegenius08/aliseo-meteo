using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace Atmo
{
    // ATMO.exe - launcher unico dell'applicazione.
    // Avvia e verifica il push-server (porta 4174), serve il frontend buildato
    // (dist) sulla porta 4173 e apre il browser. Alla chiusura termina solo i
    // processi figli creati da questo launcher, lasciando libere le porte.
    class Launcher
    {
        private const string FrontendPort = "4173";
        private const string BackendPort = "4174";
        private const string BackendHost = "127.0.0.1";
        private const int MaxRestarts = 3;
        private const int ServerReadyTimeoutMs = 25000;

        private static readonly string StatusUrl = "http://" + BackendHost + ":" + BackendPort + "/api/status";
        private static readonly string JevStatusUrl = "http://" + BackendHost + ":" + BackendPort + "/api/jev/status";

        private static string _baseDir;
        private static string _webDir;
        private static string _serverDir;
        private static string _serverScript;
        private static HttpListener _listener;
        private static Process _serverProcess;
        private static bool _ownsServer = false;
        private static int _restartCount = 0;
        private static volatile bool _shuttingDown = false;
        private static readonly object SyncRoot = new object();

        // ---------------- Job Object: i figli muoiono col launcher ----------------
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);
        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(IntPtr hJob, int infoType, IntPtr lpJobObjectInfo, uint cbJobObjectInfoLength);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);
        [DllImport("kernel32.dll")]
        private static extern bool SetConsoleCtrlHandler(HandlerRoutine handler, bool add);

        private delegate bool HandlerRoutine(uint ctrlType);
        private static readonly HandlerRoutine ConsoleHandler = OnConsoleControl;

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
            public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        private const int JobObjectExtendedLimitInformation = 9;
        private const uint JobObjectLimitKillOnJobClose = 0x2000;
        private static IntPtr _jobHandle = IntPtr.Zero;

        private static void CreateKillOnCloseJob()
        {
            try
            {
                _jobHandle = CreateJobObject(IntPtr.Zero, null);
                if (_jobHandle == IntPtr.Zero) return;
                JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                info.BasicLimitInformation.LimitFlags = JobObjectLimitKillOnJobClose;
                int length = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
                IntPtr ptr = Marshal.AllocHGlobal(length);
                try
                {
                    Marshal.StructureToPtr(info, ptr, false);
                    SetInformationJobObject(_jobHandle, JobObjectExtendedLimitInformation, ptr, (uint)length);
                }
                finally
                {
                    Marshal.FreeHGlobal(ptr);
                }
            }
            catch
            {
                _jobHandle = IntPtr.Zero;
            }
        }

        private static void AssignToJob(Process process)
        {
            if (_jobHandle == IntPtr.Zero || process == null) return;
            try
            {
                AssignProcessToJobObject(_jobHandle, process.Handle);
            }
            catch
            {
                // Senza job useremo taskkill alla chiusura.
            }
        }

        // ---------------- Entry point ----------------
        static void Main(string[] args)
        {
            Console.Title = "ATMO - Launcher";
            PrintBanner();

            Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e)
            {
                e.Cancel = true;
                Shutdown();
            };
            AppDomain.CurrentDomain.ProcessExit += delegate(object sender, EventArgs e) { Shutdown(); };
            try { SetConsoleCtrlHandler(ConsoleHandler, true); }
            catch { }

            CreateKillOnCloseJob();

            _baseDir = AppDomain.CurrentDomain.BaseDirectory;

            _webDir = FindDir("dist");
            if (_webDir == null)
            {
                Error("Cartella 'dist' non trovata. Esegui 'npm run build' prima di lanciare ATMO.");
                Pause();
                return;
            }

            _serverDir = FindDir("push-server");
            if (_serverDir == null)
            {
                Error("Cartella 'push-server' non trovata accanto ad ATMO.exe.");
                Pause();
                return;
            }

            _serverScript = Path.Combine(_serverDir, "server.mjs");
            if (!File.Exists(_serverScript))
            {
                Error("File push-server\\server.mjs non trovato.");
                Pause();
                return;
            }

            Info("Frontend : " + _webDir);
            Info("Backend  : " + _serverDir);

            // 1. Backend: riusa se gia' attivo, altrimenti avvialo e attendi l'health check.
            bool backendReady = EnsureBackend();

            // 2. Jev: verifica di disponibilita' (non bloccante).
            if (backendReady)
            {
                string jevBody;
                if (WaitForHttp(JevStatusUrl, 4000, out jevBody))
                {
                    Info("Jev status: " + Compact(jevBody));
                }
                else
                {
                    Warn("Jev non raggiungibile: l'app usara' il motore statistico.");
                }
            }

            // 3. Frontend statico su 4173 + apertura browser.
            if (!StartFrontend())
            {
                Shutdown();
                Pause();
                return;
            }

            StartMonitor();

            Console.WriteLine();
            Console.ForegroundColor = ConsoleColor.White;
            Console.WriteLine("==========================================================================");
            Console.WriteLine(" ATMO e' attivo nel browser: http://localhost:" + FrontendPort + "/");
            Console.WriteLine(" Backend push/Jev: " + (backendReady ? "ONLINE" : "OFFLINE (fallback statistico)"));
            Console.WriteLine(" Premi INVIO (o chiudi la finestra) per arrestare tutto ed uscire.");
            Console.WriteLine("==========================================================================");
            Console.ResetColor();

            Console.ReadLine();
            Shutdown();
        }

        private static bool OnConsoleControl(uint ctrlType)
        {
            Shutdown();
            return false;
        }

        // ---------------- Backend ----------------
        private static bool EnsureBackend()
        {
            string body;
            if (WaitForHttp(StatusUrl, 1500, out body))
            {
                Warn("push-server gia' attivo sulla porta " + BackendPort + ": lo riuso (non sara' chiuso da ATMO).");
                _ownsServer = false;
                return true;
            }

            if (!StartServer()) return false;

            if (WaitForHttp(StatusUrl, ServerReadyTimeoutMs, out body))
            {
                Info("push-server pronto: " + Compact(body));
                return true;
            }

            Warn("Il push-server non ha risposto entro il timeout. Un solo tentativo di riavvio...");
            KillOwnedServer();
            Thread.Sleep(800);

            if (StartServer() && WaitForHttp(StatusUrl, ServerReadyTimeoutMs, out body))
            {
                Info("push-server pronto al secondo tentativo.");
                return true;
            }

            Error("push-server non avviabile. ATMO partira' comunque con il motore statistico.");
            KillOwnedServer();
            return false;
        }

        private static bool StartServer()
        {
            string node = FindNode();
            if (node == null)
            {
                Error("Node.js non trovato. Installa Node o metti node.exe accanto ad ATMO.exe.");
                return false;
            }

            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = node;
                psi.Arguments = "\"" + _serverScript + "\"";
                psi.WorkingDirectory = _serverDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;

                Process process = new Process();
                process.StartInfo = psi;
                process.EnableRaisingEvents = true;
                process.OutputDataReceived += delegate(object s, DataReceivedEventArgs e)
                {
                    if (e.Data != null) Info("[server] " + e.Data);
                };
                process.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e)
                {
                    if (e.Data != null) Warn("[server] " + e.Data);
                };
                process.Start();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();
                AssignToJob(process);

                lock (SyncRoot)
                {
                    _serverProcess = process;
                    _ownsServer = true;
                }
                Info("push-server avviato (PID " + process.Id + ").");
                return true;
            }
            catch (Exception ex)
            {
                Error("Avvio del push-server fallito: " + ex.Message);
                return false;
            }
        }

        private static string FindNode()
        {
            string bundled = Path.Combine(_baseDir, "node", "node.exe");
            if (File.Exists(bundled)) return bundled;
            string bundledFlat = Path.Combine(_baseDir, "node.exe");
            if (File.Exists(bundledFlat)) return bundledFlat;

            string env = Environment.GetEnvironmentVariable("ATMO_NODE");
            if (!string.IsNullOrEmpty(env) && File.Exists(env)) return env;

            string path = Environment.GetEnvironmentVariable("PATH");
            if (!string.IsNullOrEmpty(path))
            {
                string[] dirs = path.Split(';');
                for (int i = 0; i < dirs.Length; i++)
                {
                    if (dirs[i] == null || dirs[i].Length == 0) continue;
                    try
                    {
                        string candidate = Path.Combine(dirs[i].Trim(), "node.exe");
                        if (File.Exists(candidate)) return candidate;
                    }
                    catch { }
                }
            }
            return null;
        }

        private static void StartMonitor()
        {
            Thread thread = new Thread(MonitorLoop);
            thread.IsBackground = true;
            thread.Start();
        }

        private static void MonitorLoop()
        {
            while (!_shuttingDown)
            {
                Thread.Sleep(5000);
                if (_shuttingDown) return;

                Process process;
                lock (SyncRoot) { process = _serverProcess; }
                if (process == null) continue;

                try
                {
                    if (!process.HasExited) continue;

                    if (_restartCount >= MaxRestarts)
                    {
                        Warn("push-server terminato: limite di riavvii raggiunto. Resto in fallback statistico.");
                        lock (SyncRoot) { _serverProcess = null; _ownsServer = false; }
                        continue;
                    }

                    _restartCount++;
                    Warn("push-server terminato: riavvio (" + _restartCount + "/" + MaxRestarts + ")...");
                    if (StartServer())
                    {
                        string body;
                        if (WaitForHttp(StatusUrl, ServerReadyTimeoutMs, out body))
                        {
                            Info("push-server ripristinato.");
                        }
                    }
                }
                catch
                {
                    // Non far mai morire il monitor.
                }
            }
        }

        // ---------------- Frontend statico ----------------
        private static bool StartFrontend()
        {
            try
            {
                _listener = new HttpListener();
                _listener.Prefixes.Add("http://127.0.0.1:" + FrontendPort + "/");
                _listener.Prefixes.Add("http://localhost:" + FrontendPort + "/");
                _listener.Start();
            }
            catch (Exception ex)
            {
                Error("Impossibile aprire la porta " + FrontendPort + " (gia' occupata?): " + ex.Message);
                return false;
            }

            Info("Frontend in ascolto su http://localhost:" + FrontendPort + "/");

            ThreadPool.QueueUserWorkItem(delegate(object state)
            {
                try
                {
                    while (_listener.IsListening)
                    {
                        HttpListenerContext context = _listener.GetContext();
                        ThreadPool.QueueUserWorkItem(delegate(object c) { ProcessRequest((HttpListenerContext)c); }, context);
                    }
                }
                catch { }
            });

            OpenBrowser("http://localhost:" + FrontendPort + "/");
            return true;
        }

        private static void ProcessRequest(HttpListenerContext context)
        {
            HttpListenerRequest request = context.Request;
            HttpListenerResponse response = context.Response;
            try
            {
                string urlPath = request.Url.LocalPath;
                if (urlPath == "/") urlPath = "/index.html";

                // Anti path-traversal: il percorso risolto deve restare dentro
                // _webDir. Senza questo controllo, richieste come
                // /../push-server/.env potevano leggere file fuori da dist/
                // (chiavi VAPID/Jev incluse), e con CORS '*' qualsiasi sito
                // aperto nel browser poteva leggerne il contenuto.
                string webRoot = Path.GetFullPath(_webDir);
                string filePath = Path.GetFullPath(Path.Combine(webRoot,
                    urlPath.Substring(1).Replace('/', Path.DirectorySeparatorChar)));
                if (!filePath.StartsWith(webRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                    || !File.Exists(filePath))
                {
                    filePath = Path.Combine(webRoot, "index.html");
                }

                byte[] buffer = File.ReadAllBytes(filePath);
                response.ContentLength64 = buffer.Length;
                response.ContentType = GetMimeType(Path.GetExtension(filePath));
                // Niente CORS: il frontend è servito da qui, same-origin.
                response.Headers.Add("X-Content-Type-Options", "nosniff");
                response.OutputStream.Write(buffer, 0, buffer.Length);
            }
            catch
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
            switch (extension.ToLowerInvariant())
            {
                case ".html":
                case ".htm":
                    return "text/html; charset=utf-8";
                case ".css":
                    return "text/css; charset=utf-8";
                case ".js":
                case ".mjs":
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
                case ".webmanifest":
                    return "application/manifest+json; charset=utf-8";
                case ".woff":
                    return "font/woff";
                case ".woff2":
                    return "font/woff2";
                default:
                    return "application/octet-stream";
            }
        }

        // ---------------- Chiusura ----------------
        private static void Shutdown()
        {
            lock (SyncRoot)
            {
                if (_shuttingDown) return;
                _shuttingDown = true;
            }

            Console.WriteLine();
            Warn("Arresto di ATMO...");

            try
            {
                if (_listener != null && _listener.IsListening)
                {
                    _listener.Stop();
                    _listener.Close();
                }
            }
            catch { }
            _listener = null;

            KillOwnedServer();

            if (_jobHandle != IntPtr.Zero)
            {
                try { CloseHandle(_jobHandle); } catch { }
                _jobHandle = IntPtr.Zero;
            }

            Info("Frontend e backend chiusi. Porte " + FrontendPort + " e " + BackendPort + " libere.");
        }

        private static void KillOwnedServer()
        {
            Process process;
            bool owns;
            lock (SyncRoot)
            {
                process = _serverProcess;
                owns = _ownsServer;
                _serverProcess = null;
                _ownsServer = false;
            }
            if (process == null || !owns) return;

            try
            {
                if (!process.HasExited)
                {
                    // taskkill sull'albero: termina solo il PID avviato e i suoi figli.
                    ProcessStartInfo psi = new ProcessStartInfo("taskkill", "/PID " + process.Id + " /T /F");
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    psi.RedirectStandardOutput = true;
                    psi.RedirectStandardError = true;
                    Process killer = Process.Start(psi);
                    if (killer != null) killer.WaitForExit(5000);
                }
            }
            catch { }

            try { process.Dispose(); } catch { }
        }

        // ---------------- Utility ----------------
        private static bool WaitForHttp(string url, int timeoutMs, out string body)
        {
            body = null;
            Stopwatch watch = Stopwatch.StartNew();
            while (watch.ElapsedMilliseconds < timeoutMs && !_shuttingDown)
            {
                try
                {
                    HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
                    request.Method = "GET";
                    request.Timeout = 1500;
                    request.ReadWriteTimeout = 1500;
                    request.Proxy = null;
                    request.AllowAutoRedirect = false;
                    using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                    using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    {
                        body = reader.ReadToEnd();
                        if ((int)response.StatusCode == 200) return true;
                    }
                }
                catch
                {
                    // Non ancora pronto: riprova.
                }
                if (!_shuttingDown) Thread.Sleep(400);
            }
            return false;
        }

        private static string FindDir(string name)
        {
            string dir = _baseDir;
            for (int i = 0; i < 4 && !string.IsNullOrEmpty(dir); i++)
            {
                string candidate = Path.Combine(dir, name);
                if (Directory.Exists(candidate)) return candidate;
                try { dir = Path.GetDirectoryName(dir.TrimEnd(Path.DirectorySeparatorChar)); }
                catch { dir = null; }
            }
            return null;
        }

        private static string Compact(string body)
        {
            if (string.IsNullOrEmpty(body)) return "";
            string compact = body.Replace("\r", " ").Replace("\n", " ").Trim();
            if (compact.Length > 220) compact = compact.Substring(0, 220) + "...";
            return compact;
        }

        private static void OpenBrowser(string url)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("cmd", "/c start \"\" \"" + url + "\"");
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                Process.Start(psi);
            }
            catch
            {
                try { Process.Start(url); } catch { }
            }
        }

        private static void PrintBanner()
        {
            Console.ForegroundColor = ConsoleColor.Cyan;
            Console.WriteLine("    _  _____ __  __  ___  ");
            Console.WriteLine("   / \\|_   _|  \\/  |/ _ \\ ");
            Console.WriteLine("  / _ \\ | | | |\\/| | | | |");
            Console.WriteLine(" / ___ \\| | | |  | | |_| |");
            Console.WriteLine("/_/   \\_\\_| |_|  |_|\\___/ ");
            Console.ForegroundColor = ConsoleColor.Magenta;
            Console.WriteLine("            Launcher by Fvma");
            Console.WriteLine();
            Console.ResetColor();
        }

        private static void Info(string message)
        {
            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("[OK] " + message);
            Console.ResetColor();
        }

        private static void Warn(string message)
        {
            Console.ForegroundColor = ConsoleColor.Yellow;
            Console.WriteLine("[!] " + message);
            Console.ResetColor();
        }

        private static void Error(string message)
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine("[ERRORE] " + message);
            Console.ResetColor();
        }

        private static void Pause()
        {
            Console.WriteLine("Premi un tasto per uscire...");
            try { Console.ReadKey(true); } catch { }
        }
    }
}
