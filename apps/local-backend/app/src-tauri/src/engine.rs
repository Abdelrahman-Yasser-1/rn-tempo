//! Runs one engine process per open backend. The engine prints one JSON `ready` line on stdout with its
//! public port and its admin port and token. The token is kept in this struct only: it has no `Serialize`
//! impl, no accessor the UI can reach, and its `Debug` output hides it.

use std::collections::VecDeque;
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Deserialize;

const READY_TIMEOUT: Duration = Duration::from_secs(30);
const STOP_GRACE: Duration = Duration::from_secs(5);
const TAIL_LINES: usize = 200;
const MAX_LINE: usize = 600;

/// How to start the engine: a program and the arguments that come before the engine's own command.
/// The program is the bundled single executable; everything else (serve, create, trust...)
/// goes through `engine_launch`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Launch {
    pub program: PathBuf,
    pub args: Vec<OsString>,
    /// The login shell's `PATH`, so the engine finds `mkcert`, `xcrun` and `adb`.
    pub path_env: Option<String>,
}

/// Where the bundled engine is: next to this app's own executable. `tauri dev` copies it there too.
pub fn sidecar_path() -> Option<PathBuf> {
    // Tauri strips the target triple when copying the sidecar next to the app executable.
    let name = format!(
        "{}{}",
        crate::brand::TAURI_SIDECAR,
        if cfg!(windows) { ".exe" } else { "" }
    );
    Some(std::env::current_exe().ok()?.parent()?.join(name))
}

/// The empty file `build.rs` leaves in a development build counts as missing.
fn is_built(path: &Path) -> bool {
    std::fs::metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() > 0)
}

/// The engine package of this source tree. A development build only.
#[cfg(debug_assertions)]
pub fn dev_engine_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../engine")
}

/// The newest modification time of any file under `dir`. `None` when there is no file.
#[cfg(debug_assertions)]
fn newest_mtime(dir: &Path) -> Option<std::time::SystemTime> {
    let mut newest = None;
    for entry in std::fs::read_dir(dir).ok()?.flatten() {
        let path = entry.path();
        let found = if path.is_dir() {
            newest_mtime(&path)
        } else {
            entry.metadata().ok().and_then(|meta| meta.modified().ok())
        };
        newest = newest.max(found);
    }
    newest
}

/// Development only (`tauri dev`). The engine is always the current source: `node <engine>/src/cli.ts` (Node 24 or
/// newer runs TypeScript as it is), so an old `build:sea` binary cannot answer for code that has changed. Without
/// Node, a built sidecar is used only when no file under `engine/src` is newer than it; an older one is refused
/// with the command that rebuilds it.
#[cfg(debug_assertions)]
fn dev_launch(
    sidecar: Option<&Path>,
    engine_dir: &Path,
    node: Result<String, String>,
    login_path: Option<String>,
) -> Result<Launch, String> {
    let src = engine_dir.join("src");
    let script = src.join("cli.ts");
    if script.is_file() {
        if let Ok(node) = &node {
            return Ok(Launch {
                program: PathBuf::from(node),
                args: vec![script.into_os_string()],
                path_env: login_path,
            });
        }
    }
    let rebuild = format!(
        "Run `yarn workspace {} build:sea`",
        crate::brand::PACKAGES_ENGINE
    );
    match sidecar_launch(sidecar, login_path) {
        Some(launch) => {
            let built = sidecar
                .and_then(|path| std::fs::metadata(path).ok())
                .and_then(|meta| meta.modified().ok());
            if let (Some(built), Some(newest)) = (built, newest_mtime(&src)) {
                if built < newest {
                    return Err(format!(
                        "The bundled engine is older than the engine source in {}. {rebuild} to rebuild it, or install Node {} or newer to run the source directly.",
                        src.display(),
                        crate::node::MIN_NODE_MAJOR
                    ));
                }
            }
            Ok(launch)
        }
        None => Err(match node {
            Err(reason) => format!("{reason} {rebuild}."),
            Ok(_) => format!("The engine source is missing. {rebuild}."),
        }),
    }
}

/// The bundled engine, when it is there and is not the empty development placeholder.
fn sidecar_launch(sidecar: Option<&Path>, login_path: Option<String>) -> Option<Launch> {
    sidecar.filter(|path| is_built(path)).map(|sidecar| Launch {
        program: sidecar.to_path_buf(),
        args: Vec::new(),
        path_env: login_path,
    })
}

/// Decides how to start the engine from a sidecar path. Separate from `engine_launch` so it is tested with temp files.
/// A release build runs the bundled sidecar and nothing else.
pub(crate) fn launch_from(
    sidecar: Option<&Path>,
    login_path: Option<String>,
) -> Result<Launch, String> {
    #[cfg(debug_assertions)]
    {
        dev_launch(
            sidecar,
            &dev_engine_dir(),
            crate::node::find_node(),
            login_path,
        )
    }
    #[cfg(not(debug_assertions))]
    {
        sidecar_launch(sidecar, login_path).ok_or_else(|| {
            format!(
                "The bundled engine is missing from the app. Reinstall {}.",
                crate::brand::PRODUCT_NAME
            )
        })
    }
}

/// The one place that decides how the engine is started. A release build needs no Node.js: it runs the bundled
/// single executable and nothing else.
pub fn engine_launch(login_path: Option<String>) -> Result<Launch, String> {
    let launch = launch_from(sidecar_path().as_deref(), login_path)?;
    // The development log says which engine answers, so a stale one is easy to spot. A release build stays quiet.
    #[cfg(debug_assertions)]
    #[allow(clippy::print_stderr)]
    {
        eprintln!(
            "engine: {} ({})",
            launch.describe(),
            engine_version(&dev_engine_dir())
        );
    }
    Ok(launch)
}

/// The `version` of an engine `package.json`.
#[cfg(debug_assertions)]
fn package_version(text: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(text).ok()?;
    Some(value.get("version")?.as_str()?.to_string())
}

/// The engine package version and, when git is there, the commit of the source tree, for the development log.
#[cfg(debug_assertions)]
fn engine_version(engine_dir: &Path) -> String {
    let version = std::fs::read_to_string(engine_dir.join("package.json"))
        .ok()
        .and_then(|text| package_version(&text))
        .unwrap_or_else(|| "unknown version".to_string());
    let commit = Command::new("git")
        .args(["describe", "--always", "--dirty"])
        .current_dir(engine_dir)
        .output()
        .ok()
        .filter(|out| out.status.success())
        .map(|out| String::from_utf8_lossy(&out.stdout).trim().to_string())
        .filter(|text| !text.is_empty());
    match commit {
        Some(commit) => format!("engine {version}, {commit}"),
        None => format!("engine {version}"),
    }
}

impl Launch {
    /// Which engine this starts and how, for the development log.
    #[cfg(debug_assertions)]
    fn describe(&self) -> String {
        match self.args.first() {
            Some(script) => format!(
                "from source, {} {}",
                self.program.display(),
                Path::new(script).display()
            ),
            None => format!("bundled sidecar {}", self.program.display()),
        }
    }

    pub fn command(&self, engine_args: &[OsString]) -> Command {
        let mut command = Command::new(&self.program);
        command
            .args(&self.args)
            .args(engine_args)
            .env("NO_COLOR", "1");
        if let Some(path) = &self.path_env {
            command.env("PATH", path);
        }
        // On a Mac the engine keeps the request runner's environment secrets in the keychain, not in `.data`.
        if cfg!(target_os = "macos") {
            command.env(secrets_env_name(), "keychain");
        }
        command
    }
}

/// The environment variable that tells the engine where to keep environment secrets (`TEMPO_SECRETS`).
pub fn secrets_env_name() -> String {
    format!("{}SECRETS", crate::brand::LEGACY_ENV_PREFIX)
}

/// The arguments of `serve`. The folder is the one the user opened; `--require-trust` keeps its handler routes
/// off until the folder is trusted; `--parent-stdin` makes the engine stop when this app dies.
pub fn serve_args(dir: &Path, port: Option<u16>) -> Vec<OsString> {
    let mut args: Vec<OsString> = vec!["serve".into(), dir.as_os_str().to_owned()];
    if let Some(port) = port {
        args.push("--port".into());
        args.push(port.to_string().into());
    }
    args.push("--require-trust".into());
    args.push("--parent-stdin".into());
    args
}

#[derive(Clone, PartialEq, Eq)]
pub struct Ready {
    pub name: String,
    pub scheme: String,
    pub port: u16,
    pub admin_port: u16,
    admin_token: String,
    pub notice: Option<String>,
}

impl Ready {
    /// Only the Rust proxies call this.
    pub fn token(&self) -> &str {
        &self.admin_token
    }
}

impl std::fmt::Debug for Ready {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Ready")
            .field("name", &self.name)
            .field("scheme", &self.scheme)
            .field("port", &self.port)
            .field("admin_port", &self.admin_port)
            .field("admin_token", &"<hidden>")
            .finish_non_exhaustive()
    }
}

#[derive(Deserialize)]
struct ReadyLine {
    event: String,
    name: String,
    scheme: String,
    port: u16,
    admin: AdminPart,
    #[serde(default)]
    notice: Option<String>,
}

#[derive(Deserialize)]
struct AdminPart {
    host: String,
    port: u16,
    token: String,
}

/// Reads the engine's `ready` line. Anything else (log text, a line that is not ours) is `None`.
pub fn parse_ready_line(line: &str) -> Option<Ready> {
    let parsed: ReadyLine = serde_json::from_str(line.trim()).ok()?;
    if parsed.event != "ready"
        || parsed.admin.host != "127.0.0.1"
        || !matches!(parsed.scheme.as_str(), "http" | "https")
        || parsed.admin.token.len() < 16
    {
        return None;
    }
    Some(Ready {
        name: parsed.name,
        scheme: parsed.scheme,
        port: parsed.port,
        admin_port: parsed.admin.port,
        admin_token: parsed.admin.token,
        notice: parsed.notice,
    })
}

/// The engine's stdout line for a start that failed on a busy port (UX-4):
/// `{"event":"error","code":"EADDRINUSE","port":N,"suggestedPort":M}`. Returns the free port it offers.
pub fn parse_suggested_port(line: &str) -> Option<u16> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct ErrorLine {
        event: String,
        code: Option<String>,
        suggested_port: Option<u16>,
    }
    let parsed: ErrorLine = serde_json::from_str(line.trim()).ok()?;
    (parsed.event == "error" && parsed.code.as_deref() == Some("EADDRINUSE"))
        .then_some(parsed.suggested_port)
        .flatten()
        .filter(|port| *port > 0)
}

/// A start that failed: the last lines the engine printed, and the free port it offered when the port was taken.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartFailure {
    pub message: String,
    pub suggested_port: Option<u16>,
}

impl StartFailure {
    fn plain(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            suggested_port: None,
        }
    }
}

impl std::fmt::Display for StartFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Phase {
    Starting,
    Running(Ready),
    Exited { code: Option<i32>, requested: bool },
}

struct Shared {
    phase: Mutex<Phase>,
    tail: Mutex<VecDeque<String>>,
    /// A free port the engine offered after the port was taken. Kept out of the log tail.
    suggested_port: Mutex<Option<u16>>,
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn push_line(shared: &Shared, line: &str) {
    let mut tail = lock(&shared.tail);
    if tail.len() >= TAIL_LINES {
        tail.pop_front();
    }
    tail.push_back(line.chars().take(MAX_LINE).collect());
}

pub struct Engine {
    child: Mutex<Child>,
    /// Held so the pipe stays open; the engine stops when it closes.
    _stdin: Option<ChildStdin>,
    shared: Arc<Shared>,
    stopping: Arc<AtomicBool>,
}

impl Engine {
    /// Starts the engine and waits for its `ready` line. On a failure the error carries the last stderr lines.
    pub fn start(launch: &Launch, args: &[OsString], dir: &Path) -> Result<Self, StartFailure> {
        let mut command = launch.command(args);
        command
            .current_dir(dir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let mut child = command
            .spawn()
            .map_err(|error| StartFailure::plain(format!("Could not start the engine: {error}")))?;
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        let shared = Arc::new(Shared {
            phase: Mutex::new(Phase::Starting),
            tail: Mutex::new(VecDeque::new()),
            suggested_port: Mutex::new(None),
        });
        let stopping = Arc::new(AtomicBool::new(false));
        if let Some(out) = stdout {
            let shared = Arc::clone(&shared);
            std::thread::spawn(move || {
                for line in BufReader::new(out).lines().map_while(Result::ok) {
                    if let Some(ready) = parse_ready_line(&line) {
                        *lock(&shared.phase) = Phase::Running(ready);
                    } else if let Some(port) = parse_suggested_port(&line) {
                        *lock(&shared.suggested_port) = Some(port);
                    } else {
                        push_line(&shared, &line);
                    }
                }
            });
        }
        if let Some(err) = stderr {
            let shared = Arc::clone(&shared);
            std::thread::spawn(move || {
                for line in BufReader::new(err).lines().map_while(Result::ok) {
                    push_line(&shared, &line);
                }
            });
        }
        let engine = Self {
            child: Mutex::new(child),
            _stdin: stdin,
            shared,
            stopping,
        };
        engine.wait_until_ready()?;
        Ok(engine)
    }

    fn poll_exit(&self) {
        let mut child = lock(&self.child);
        if let Ok(Some(status)) = child.try_wait() {
            drop(child);
            let mut phase = lock(&self.shared.phase);
            if !matches!(*phase, Phase::Exited { .. }) {
                *phase = Phase::Exited {
                    code: status.code(),
                    requested: self.stopping.load(Ordering::SeqCst),
                };
            }
        }
    }

    fn wait_until_ready(&self) -> Result<(), StartFailure> {
        let started = Instant::now();
        loop {
            self.poll_exit();
            match self.phase() {
                Phase::Running(_) => return Ok(()),
                Phase::Exited { .. } => {
                    // Give the reader threads a moment to deliver the last lines.
                    std::thread::sleep(Duration::from_millis(100));
                    return Err(StartFailure {
                        message: self.failure_message(),
                        suggested_port: self.suggested_port(),
                    });
                }
                Phase::Starting if started.elapsed() > READY_TIMEOUT => {
                    self.kill();
                    return Err(StartFailure::plain(
                        "The engine did not become ready in 30 seconds.",
                    ));
                }
                Phase::Starting => std::thread::sleep(Duration::from_millis(40)),
            }
        }
    }

    /// The phase, noticing an exit that nobody has looked at yet.
    pub fn phase(&self) -> Phase {
        self.poll_exit();
        lock(&self.shared.phase).clone()
    }

    /// The free port the engine offered when its port was taken.
    pub fn suggested_port(&self) -> Option<u16> {
        *lock(&self.shared.suggested_port)
    }

    pub fn tail(&self) -> Vec<String> {
        lock(&self.shared.tail).iter().cloned().collect()
    }

    /// The last few lines the engine printed, as one message.
    pub fn failure_message(&self) -> String {
        let tail = self.tail();
        let last: Vec<&str> = tail
            .iter()
            .rev()
            .take(6)
            .rev()
            .map(String::as_str)
            .collect();
        if last.is_empty() {
            "The engine stopped without a message.".to_string()
        } else {
            last.join("\n")
        }
    }

    fn kill(&self) {
        let _ = lock(&self.child).kill();
    }

    /// Asks the engine to stop (SIGTERM, so it closes its database), then kills it after a short grace.
    pub fn stop(&self) {
        self.stopping.store(true, Ordering::SeqCst);
        let pid = lock(&self.child).id();
        #[cfg(unix)]
        {
            let _ = Command::new("kill")
                .args(["-TERM", &pid.to_string()])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
        #[cfg(not(unix))]
        {
            let _ = pid;
            self.kill();
        }
        let started = Instant::now();
        while started.elapsed() < STOP_GRACE {
            if matches!(self.phase(), Phase::Exited { .. }) {
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        self.kill();
        let _ = lock(&self.child).wait();
        *lock(&self.shared.phase) = Phase::Exited {
            code: None,
            requested: true,
        };
    }
}

#[cfg(test)]
mod tests {
    #[cfg(debug_assertions)]
    #[test]
    fn ac_m9_the_log_names_the_engine_package_version() {
        assert_eq!(
            package_version(r#"{"name":"x","version":"1.2.3"}"#).as_deref(),
            Some("1.2.3")
        );
        assert_eq!(package_version("{}"), None);
        assert!(engine_version(&dev_engine_dir()).starts_with("engine "));
        assert!(engine_version(Path::new("/nonexistent")).contains("unknown version"));
    }

    use super::*;
    use tempfile::tempdir;

    const READY: &str = r#"{"event":"ready","name":"shop","scheme":"https","port":8556,"admin":{"host":"127.0.0.1","port":50123,"token":"fake-admin-token-for-tests"}}"#;

    #[test]
    fn parses_the_ready_line() {
        let ready = parse_ready_line(READY).unwrap();
        assert_eq!(
            (
                ready.name.as_str(),
                ready.scheme.as_str(),
                ready.port,
                ready.admin_port
            ),
            ("shop", "https", 8556, 50123)
        );
        assert_eq!(ready.token(), "fake-admin-token-for-tests");
        assert!(format!("{ready:?}").contains("<hidden>"));
        assert!(!format!("{ready:?}").contains("fake-admin"));
    }

    #[test]
    fn ignores_everything_that_is_not_a_good_ready_line() {
        for bad in [
            "",
            "shop: https://localhost:8556",
            r#"{"event":"log"}"#,
            r#"{"event":"ready","name":"x","scheme":"ftp","port":1,"admin":{"host":"127.0.0.1","port":2,"token":"fake-admin-token-for-tests"}}"#,
            // An admin address that is not loopback is refused, so the token is never sent anywhere else.
            r#"{"event":"ready","name":"x","scheme":"http","port":1,"admin":{"host":"10.0.0.5","port":2,"token":"fake-admin-token-for-tests"}}"#,
            r#"{"event":"ready","name":"x","scheme":"http","port":1,"admin":{"host":"127.0.0.1","port":2,"token":"short"}}"#,
            r#"{"event":"ready","name":"x","scheme":"http","port":99999,"admin":{"host":"127.0.0.1","port":2,"token":"fake-admin-token-for-tests"}}"#,
        ] {
            assert!(parse_ready_line(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn the_start_function_runs_the_sidecar_with_no_node() {
        let dir = tempdir().unwrap();
        let sidecar = dir.path().join(crate::brand::TAURI_SIDECAR);
        std::fs::write(&sidecar, "binary").unwrap();
        let launch = sidecar_launch(Some(&sidecar), Some("/opt/bin:/usr/bin".into())).unwrap();
        assert_eq!(launch.program, sidecar);
        assert!(launch.args.is_empty());
        assert_eq!(launch.path_env.as_deref(), Some("/opt/bin:/usr/bin"));
        let command = launch.command(&serve_args(Path::new("/work/shop"), Some(8556)));
        assert_eq!(command.get_program(), sidecar.as_os_str());
        let args: Vec<_> = command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert_eq!(
            args,
            [
                "serve",
                "/work/shop",
                "--port",
                "8556",
                "--require-trust",
                "--parent-stdin"
            ]
        );
    }

    #[test]
    fn a_mac_engine_keeps_environment_secrets_in_the_keychain() {
        let dir = tempdir().unwrap();
        let sidecar = dir.path().join(crate::brand::TAURI_SIDECAR);
        std::fs::write(&sidecar, "binary").unwrap();
        let launch = sidecar_launch(Some(&sidecar), None).unwrap();
        let command = launch.command(&[]);
        let secrets = command
            .get_envs()
            .find(|(name, _)| name.to_string_lossy() == secrets_env_name())
            .and_then(|(_, value)| value.map(|v| v.to_string_lossy().into_owned()));
        assert_eq!(secrets_env_name(), "TEMPO_SECRETS");
        if cfg!(target_os = "macos") {
            assert_eq!(secrets.as_deref(), Some("keychain"));
        } else {
            assert_eq!(secrets, None);
        }
    }

    #[test]
    fn an_empty_or_missing_sidecar_is_not_used() {
        let dir = tempdir().unwrap();
        let empty = dir.path().join(crate::brand::TAURI_SIDECAR);
        std::fs::write(&empty, "").unwrap();
        assert!(!is_built(&empty));
        assert!(!is_built(&dir.path().join("nothing")));
        let real = dir.path().join("real");
        std::fs::write(&real, "x").unwrap();
        assert!(is_built(&real));
        assert!(sidecar_launch(Some(&empty), None).is_none());
        // A release build says the engine is missing. A development build runs the source or says what to run
        // (Node may or may not be installed here); it never panics.
        let result = launch_from(Some(&empty), None);
        #[cfg(not(debug_assertions))]
        assert!(result.unwrap_err().contains("bundled engine is missing"));
        #[cfg(debug_assertions)]
        drop(result);
    }

    #[cfg(debug_assertions)]
    mod dev {
        use super::*;
        use std::time::SystemTime;

        fn engine_with_source(dir: &Path) -> PathBuf {
            let engine = dir.join("engine");
            std::fs::create_dir_all(engine.join("src/nested")).unwrap();
            std::fs::write(engine.join("src/cli.ts"), "// cli").unwrap();
            std::fs::write(engine.join("src/nested/app.ts"), "// app").unwrap();
            engine
        }

        fn sidecar_aged(dir: &Path, age: Duration) -> PathBuf {
            let sidecar = dir.join(crate::brand::TAURI_SIDECAR);
            std::fs::write(&sidecar, "binary").unwrap();
            let file = std::fs::File::options().write(true).open(&sidecar).unwrap();
            file.set_modified(SystemTime::now() - age).unwrap();
            sidecar
        }

        fn touch(path: &Path, age: Duration) {
            let file = std::fs::File::options().write(true).open(path).unwrap();
            file.set_modified(SystemTime::now() - age).unwrap();
        }

        #[test]
        fn ac_m9_runs_the_engine_from_source_when_node_is_there() {
            let dir = tempdir().unwrap();
            let engine = engine_with_source(dir.path());
            // Even a fresh sidecar does not win: the source is always the current engine.
            let sidecar = sidecar_aged(dir.path(), Duration::ZERO);
            let launch = dev_launch(
                Some(&sidecar),
                &engine,
                Ok("/usr/bin/node".into()),
                Some("/p".into()),
            )
            .unwrap();
            assert_eq!(launch.program, PathBuf::from("/usr/bin/node"));
            assert_eq!(launch.args, [engine.join("src/cli.ts").into_os_string()]);
            assert_eq!(launch.path_env.as_deref(), Some("/p"));
            assert!(launch.describe().starts_with("from source"));
        }

        #[test]
        fn ac_m9_a_stale_sidecar_is_refused_without_node() {
            let dir = tempdir().unwrap();
            let engine = engine_with_source(dir.path());
            let sidecar = sidecar_aged(dir.path(), Duration::from_secs(3600));
            // Only a file in a nested folder is newer than the binary.
            touch(&engine.join("src/nested/app.ts"), Duration::from_secs(60));
            touch(&engine.join("src/cli.ts"), Duration::from_secs(7200));
            let error = dev_launch(Some(&sidecar), &engine, Err("no node".into()), None)
                .map(|_| ())
                .unwrap_err();
            assert!(error.contains("older than the engine source"), "{error}");
            assert!(error.contains("build:sea"), "{error}");
        }

        #[test]
        fn ac_m9_a_current_sidecar_is_used_without_node() {
            let dir = tempdir().unwrap();
            let engine = engine_with_source(dir.path());
            for file in ["src/cli.ts", "src/nested/app.ts"] {
                touch(&engine.join(file), Duration::from_secs(7200));
            }
            let sidecar = sidecar_aged(dir.path(), Duration::from_secs(3600));
            let launch = dev_launch(Some(&sidecar), &engine, Err("no node".into()), None).unwrap();
            assert_eq!(launch.program, sidecar);
            assert!(launch.describe().starts_with("bundled sidecar"));
        }

        #[test]
        fn ac_m9_no_node_and_no_sidecar_says_how_to_build() {
            let dir = tempdir().unwrap();
            let engine = engine_with_source(dir.path());
            let error = dev_launch(None, &engine, Err("Node.js was not found.".into()), None)
                .map(|_| ())
                .unwrap_err();
            assert!(error.contains("Node.js was not found."), "{error}");
            assert!(error.contains("build:sea"), "{error}");
        }
    }

    #[test]
    fn serve_args_without_a_port() {
        let args = serve_args(Path::new("/b"), None);
        assert_eq!(
            args,
            ["serve", "/b", "--require-trust", "--parent-stdin"].map(OsString::from)
        );
    }

    fn shell(script: &str) -> Launch {
        Launch {
            program: PathBuf::from("/bin/sh"),
            args: vec!["-c".into(), script.into()],
            path_env: None,
        }
    }

    #[cfg(unix)]
    #[test]
    fn starts_reads_ready_and_stops_a_child() {
        let dir = tempdir().unwrap();
        let script = format!("echo 'booting' >&2; echo '{READY}'; while true; do sleep 1; done");
        let engine = Engine::start(&shell(&script), &[], dir.path()).unwrap();
        assert!(matches!(engine.phase(), Phase::Running(_)));
        engine.stop();
        assert!(matches!(
            engine.phase(),
            Phase::Exited {
                requested: true,
                ..
            }
        ));
    }

    #[cfg(unix)]
    #[test]
    fn a_crash_before_ready_reports_the_last_stderr_lines() {
        let dir = tempdir().unwrap();
        let error = Engine::start(
            &shell("echo 'EADDRINUSE: port 8556 is busy' >&2; exit 1"),
            &[],
            dir.path(),
        )
        .map(|_| ())
        .unwrap_err();
        assert!(error.message.contains("EADDRINUSE"), "{error}");
        assert_eq!(error.suggested_port, None);
    }

    #[test]
    fn reads_the_port_the_engine_suggests() {
        let line = r#"{"event":"error","code":"EADDRINUSE","port":8556,"suggestedPort":8557}"#;
        assert_eq!(parse_suggested_port(line), Some(8557));
        for other in [
            r#"{"event":"error","code":"EADDRINUSE","port":8556}"#,
            r#"{"event":"error","code":"EACCES","suggestedPort":8557}"#,
            r#"{"event":"ready","suggestedPort":8557}"#,
            r#"{"event":"error","code":"EADDRINUSE","suggestedPort":0}"#,
            "EADDRINUSE: port 8556 is busy",
        ] {
            assert_eq!(parse_suggested_port(other), None, "{other}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_busy_port_failure_carries_the_suggested_port_and_hides_the_json_line() {
        let dir = tempdir().unwrap();
        let script = r#"echo 'Port 8556 is already in use. Port 8557 is free: start with --port 8557.' >&2; echo '{"event":"error","code":"EADDRINUSE","port":8556,"suggestedPort":8557}'; exit 1"#;
        let error = Engine::start(&shell(script), &[], dir.path())
            .map(|_| ())
            .unwrap_err();
        assert_eq!(error.suggested_port, Some(8557));
        assert!(error.message.contains("already in use"), "{error}");
        assert!(!error.message.contains("suggestedPort"), "{error}");
    }

    #[cfg(unix)]
    #[test]
    fn a_crash_after_ready_is_noticed() {
        let dir = tempdir().unwrap();
        let script = format!("echo '{READY}'; echo 'boom' >&2; sleep 0.3; exit 3");
        let engine = Engine::start(&shell(&script), &[], dir.path()).unwrap();
        std::thread::sleep(Duration::from_millis(900));
        assert!(matches!(
            engine.phase(),
            Phase::Exited {
                code: Some(3),
                requested: false
            }
        ));
        assert!(engine.failure_message().contains("boom"));
    }

    #[test]
    fn the_tail_keeps_only_the_newest_lines() {
        let shared = Shared {
            phase: Mutex::new(Phase::Starting),
            tail: Mutex::new(VecDeque::new()),
            suggested_port: Mutex::new(None),
        };
        for index in 0..300 {
            push_line(&shared, &format!("line {index}"));
        }
        let tail = lock(&shared.tail);
        assert_eq!(tail.len(), TAIL_LINES);
        assert_eq!(tail.back().map(String::as_str), Some("line 299"));
    }
}
