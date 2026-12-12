//! Finds the devices an app may run on (T17.F1) and reads whether each one trusts the local CA (T17.F2).
//!
//! Everything here only reads, apart from `open_android_security`, which opens a settings screen on an Android device
//! when the user presses its button. Installing the CA goes through the engine's fixed `trust` commands.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::Duration;

use serde::Serialize;

use crate::simulators;

/// Where the engine's `trust android` copies the CA (`ANDROID_CA_PATH` in `engine/src/trust.ts`).
pub const ANDROID_CA_PATH: &str = "/sdcard/Download/tempo-dev-ca.pem";
/// Android keeps user-installed CAs here, named by the old OpenSSL subject hash.
const ANDROID_USER_CAS: &str = "/data/misc/user/0/cacerts-added";
/// A device that does not answer within this time is listed without the details it did not give.
const STEP_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DeviceKind {
    IosSimulator,
    AndroidEmulator,
    AndroidDevice,
    Browsers,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Trust {
    Trusted,
    InstalledNotTrusted,
    NotInstalled,
    Unknown,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Device {
    /// The simulator udid, the adb serial, or `browsers`.
    pub id: String,
    pub kind: DeviceKind,
    pub name: String,
    /// The runtime (`iOS 18.0`), the Android API level, or a state such as `unauthorized`.
    pub detail: Option<String>,
    /// The host the device reaches this computer on. `None` means the computer's network address.
    pub host: Option<String>,
    pub trust: Trust,
    /// Why the state is what it is, or what is left to do, in a sentence.
    pub trust_note: Option<String>,
    /// `false` for an Android device that is unauthorized or offline: nothing can be installed on it yet.
    pub ready: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceList {
    pub devices: Vec<Device>,
    /// A tool that could not be used (`adb was not found…`), so an empty list is not mistaken for "no devices".
    pub problems: Vec<String>,
    /// Whether the local CA exists yet. Without it, every state is unknown.
    pub has_ca: bool,
}

/// What a program printed and whether it succeeded. `None` when it could not start or took too long.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Output {
    pub ok: bool,
    pub stdout: String,
}

/// Runs external programs. Tests pass a fake, so they never need adb, xcrun or a Mac.
pub trait Runner {
    fn run(&self, program: &str, args: &[&str]) -> Option<Output>;
}

pub struct SystemRunner {
    pub path: Option<String>,
}

impl Runner for SystemRunner {
    fn run(&self, program: &str, args: &[&str]) -> Option<Output> {
        let mut command = Command::new(program);
        command
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        if let Some(path) = &self.path {
            command.env("PATH", path);
        }
        let mut child = command.spawn().ok()?;
        let mut stdout = child.stdout.take()?;
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let mut text = String::new();
            let _ = std::io::Read::read_to_string(&mut stdout, &mut text);
            let _ = tx.send(text);
        });
        let text = rx.recv_timeout(STEP_TIMEOUT).ok();
        if text.is_none() {
            let _ = child.kill();
        }
        let status = child.wait().ok()?;
        Some(Output {
            ok: status.success(),
            stdout: text?,
        })
    }
}

/// The login shell's `PATH`, plus the Android SDK's platform-tools, where Android Studio puts `adb`.
pub fn tool_path(login_path: Option<String>, home: Option<&Path>) -> Option<String> {
    let base = login_path.or_else(|| std::env::var("PATH").ok());
    let mut extra: Vec<PathBuf> = Vec::new();
    for key in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Ok(root) = std::env::var(key) {
            extra.push(Path::new(&root).join("platform-tools"));
        }
    }
    if let Some(home) = home {
        extra.push(home.join("Library/Android/sdk/platform-tools"));
        extra.push(home.join("Android/Sdk/platform-tools"));
    }
    let extra: Vec<String> = extra
        .into_iter()
        .filter(|dir| dir.is_dir())
        .map(|dir| dir.display().to_string())
        .collect();
    match (base, extra.is_empty()) {
        (base, true) => base,
        (Some(base), false) => Some(format!("{base}:{}", extra.join(":"))),
        (None, false) => Some(extra.join(":")),
    }
}

// ---- adb

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AdbDevice {
    pub serial: String,
    /// `device`, `unauthorized`, `offline`…
    pub state: String,
    pub model: Option<String>,
}

impl AdbDevice {
    pub fn is_emulator(&self) -> bool {
        self.serial.starts_with("emulator-")
    }
}

/// Reads `adb devices -l`. Header, daemon and blank lines are skipped.
pub fn parse_adb_devices(text: &str) -> Vec<AdbDevice> {
    text.lines()
        .filter(|line| !line.starts_with("List of devices") && !line.starts_with('*'))
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let serial = parts.next()?.to_string();
            let state = parts.next()?.to_string();
            let model = parts
                .find_map(|part| part.strip_prefix("model:"))
                .map(|model| model.replace('_', " "));
            crate::cli::valid_serial(&serial).then_some(AdbDevice {
                serial,
                state,
                model,
            })
        })
        .collect()
}

/// `adb emu avd name` prints the name, then `OK`.
pub fn parse_avd_name(text: &str) -> Option<String> {
    text.lines()
        .map(str::trim)
        .find(|line| !line.is_empty() && *line != "OK")
        .map(|name| name.replace('_', " "))
}

/// `getprop ro.build.version.sdk` prints a number such as `35`.
pub fn parse_api_level(text: &str) -> Option<String> {
    let level = text.trim();
    (!level.is_empty() && level.chars().all(|c| c.is_ascii_digit())).then(|| format!("API {level}"))
}

// ---- the CA

/// The local CA and the two ways devices name it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ca {
    pub file: PathBuf,
    /// SHA-256 of the certificate, upper-case hex without colons.
    pub sha256: String,
    /// The old OpenSSL subject hash Android uses as the file name (`a1b2c3d4`). `None` when openssl did not say.
    pub android_hash: Option<String>,
}

/// `openssl x509 -fingerprint -sha256` prints `SHA256 Fingerprint=AB:CD:…` (LibreSSL) or `sha256 Fingerprint=…`.
pub fn parse_fingerprint(text: &str) -> Option<String> {
    let value = text.lines().find_map(|line| {
        let (label, value) = line.split_once('=')?;
        label
            .to_ascii_lowercase()
            .contains("fingerprint")
            .then_some(value)
    })?;
    let hex: String = value.chars().filter(|c| *c != ':').collect();
    (hex.len() == 64 && hex.chars().all(|c| c.is_ascii_hexdigit()))
        .then(|| hex.to_ascii_uppercase())
}

/// `openssl x509 -subject_hash_old` prints eight hex digits.
pub fn parse_subject_hash(text: &str) -> Option<String> {
    let hash = text.lines().next()?.trim().to_ascii_lowercase();
    (hash.len() == 8 && hash.chars().all(|c| c.is_ascii_hexdigit())).then_some(hash)
}

/// Finds mkcert's CA (the same CA for every backend) and reads its names with openssl.
pub fn read_ca(run: &dyn Runner) -> Option<Ca> {
    let root = run.run("mkcert", &["-CAROOT"]).filter(|out| out.ok)?;
    let file = Path::new(root.stdout.trim()).join("rootCA.pem");
    if !file.is_file() {
        return None;
    }
    let file_arg = file.to_str()?;
    let sha256 = run
        .run(
            "openssl",
            &["x509", "-noout", "-fingerprint", "-sha256", "-in", file_arg],
        )
        .filter(|out| out.ok)
        .and_then(|out| parse_fingerprint(&out.stdout))?;
    let android_hash = run
        .run(
            "openssl",
            &["x509", "-noout", "-subject_hash_old", "-in", file_arg],
        )
        .filter(|out| out.ok)
        .and_then(|out| parse_subject_hash(&out.stdout));
    Some(Ca {
        file,
        sha256,
        android_hash,
    })
}

// ---- trust per device

type State = (Trust, Option<String>);

fn note(trust: Trust, text: &str) -> State {
    (trust, Some(text.to_string()))
}

/// A simulator's trusted roots live in its TrustStore database, keyed by the certificate's SHA-256.
pub fn simulator_trust_store(home: &Path, udid: &str) -> PathBuf {
    home.join("Library/Developer/CoreSimulator/Devices")
        .join(udid)
        .join("data/private/var/protected/trustd/private/TrustStore.sqlite3")
}

pub fn ios_trust(run: &dyn Runner, ca: &Ca, store: &Path) -> State {
    if !store.is_file() {
        return note(
            Trust::NotInstalled,
            "This simulator has no added certificates yet.",
        );
    }
    let Some(store_arg) = store.to_str() else {
        return (Trust::Unknown, None);
    };
    match run
        .run(
            "sqlite3",
            &["-readonly", store_arg, "SELECT hex(sha256) FROM tsettings;"],
        )
        .filter(|out| out.ok)
    {
        Some(out) if out.stdout.lines().any(|line| line.trim() == ca.sha256) => note(
            Trust::Trusted,
            "Restart your app if it was running when the CA was added.",
        ),
        Some(_) => (Trust::NotInstalled, None),
        None => note(
            Trust::Unknown,
            "The simulator's trust store could not be read.",
        ),
    }
}

pub fn android_trust(run: &dyn Runner, ca: &Ca, serial: &str) -> State {
    let listed = run
        .run("adb", &["-s", serial, "shell", "ls", ANDROID_USER_CAS])
        .filter(|out| out.ok);
    if let (Some(listed), Some(hash)) = (&listed, &ca.android_hash) {
        let file = format!("{hash}.0");
        return if listed.stdout.split_whitespace().any(|name| name == file) {
            note(
                Trust::Trusted,
                "Installed as a user CA. Only builds whose network security config trusts user CAs (usually debug builds) accept it.",
            )
        } else {
            (Trust::NotInstalled, None)
        };
    }
    let copied = run
        .run("adb", &["-s", serial, "shell", "ls", ANDROID_CA_PATH])
        .is_some_and(|out| out.ok);
    if copied {
        note(
            Trust::Unknown,
            "The CA is in Download. If you have not installed it yet, do it in the security settings.",
        )
    } else {
        note(
            Trust::Unknown,
            "Android does not show its user CAs to other apps, so the state can't be read.",
        )
    }
}

/// Lines `SHA-256 hash: …` of `security find-certificate -a -c mkcert -Z` (mkcert names its CA `mkcert …`).
pub fn keychain_has(text: &str, sha256: &str) -> bool {
    text.lines().any(|line| {
        line.trim()
            .strip_prefix("SHA-256 hash:")
            .is_some_and(|hash| hash.trim().eq_ignore_ascii_case(sha256))
    })
}

pub fn mac_trust(run: &dyn Runner, ca: &Ca) -> State {
    let Some(found) = run
        .run(
            "security",
            &["find-certificate", "-a", "-c", "mkcert", "-Z"],
        )
        .filter(|out| out.ok)
    else {
        return note(Trust::Unknown, "The keychains could not be read.");
    };
    if !keychain_has(&found.stdout, &ca.sha256) {
        return (Trust::NotInstalled, None);
    }
    let Some(file) = ca.file.to_str() else {
        return (Trust::Unknown, None);
    };
    let verified = run
        .run("security", &["verify-cert", "-c", file, "-L", "-q"])
        .is_some_and(|out| out.ok);
    if verified {
        note(
            Trust::Trusted,
            "Safari, Chrome and Edge use it. Firefox uses it only when it is set to trust the system's certificates.",
        )
    } else {
        note(
            Trust::InstalledNotTrusted,
            "The CA is in a keychain but is not marked as trusted.",
        )
    }
}

// ---- the list

pub struct Discovery<'a> {
    pub run: &'a dyn Runner,
    pub home: Option<&'a Path>,
    /// macOS only: simulators and the Mac's own trust store exist only there.
    pub mac: bool,
}

impl Discovery<'_> {
    pub fn list(&self) -> DeviceList {
        let ca = read_ca(self.run);
        let mut devices = Vec::new();
        let mut problems = Vec::new();
        let unknown = || note(Trust::Unknown, "Create a certificate first.");

        if self.mac {
            let (trust, trust_note) = ca
                .as_ref()
                .map_or_else(unknown, |ca| mac_trust(self.run, ca));
            devices.push(Device {
                id: "browsers".to_string(),
                kind: DeviceKind::Browsers,
                name: "Browsers on this Mac".to_string(),
                detail: None,
                host: Some("localhost".to_string()),
                trust,
                trust_note,
                ready: true,
            });
            match self
                .run
                .run("xcrun", &["simctl", "list", "devices", "booted", "-j"])
            {
                Some(out) if out.ok => match simulators::parse(&out.stdout) {
                    Ok(found) => {
                        // The udid becomes part of a path, so only a well-formed one is used.
                        for simulator in found
                            .into_iter()
                            .filter(|s| crate::cli::valid_udid(&s.udid))
                        {
                            let (trust, trust_note) = match (&ca, self.home) {
                                (Some(ca), Some(home)) => ios_trust(
                                    self.run,
                                    ca,
                                    &simulator_trust_store(home, &simulator.udid),
                                ),
                                (Some(_), None) => (Trust::Unknown, None),
                                (None, _) => unknown(),
                            };
                            devices.push(Device {
                                id: simulator.udid,
                                kind: DeviceKind::IosSimulator,
                                name: simulator.name,
                                detail: Some(simulator.runtime),
                                host: Some("localhost".to_string()),
                                trust,
                                trust_note,
                                ready: true,
                            });
                        }
                    }
                    Err(error) => problems.push(error),
                },
                Some(_) => problems.push("simctl could not list the simulators.".to_string()),
                None => problems
                    .push("xcrun was not found. Install Xcode to see iOS simulators.".to_string()),
            }
        }

        match self.run.run("adb", &["devices", "-l"]) {
            Some(out) if out.ok => {
                for found in parse_adb_devices(&out.stdout) {
                    devices.push(self.android(found, ca.as_ref()));
                }
            }
            Some(_) => problems.push("adb could not list the Android devices.".to_string()),
            None => problems.push(
                "adb was not found. Install Android platform-tools to see Android devices."
                    .to_string(),
            ),
        }
        DeviceList {
            devices,
            problems,
            has_ca: ca.is_some(),
        }
    }

    fn android(&self, found: AdbDevice, ca: Option<&Ca>) -> Device {
        let emulator = found.is_emulator();
        let kind = if emulator {
            DeviceKind::AndroidEmulator
        } else {
            DeviceKind::AndroidDevice
        };
        // The emulator reaches this computer at 10.0.2.2; a USB device needs the network address.
        let host = emulator.then(|| "10.0.2.2".to_string());
        if found.state != "device" {
            let why = if found.state == "unauthorized" {
                "Allow USB debugging on the device, then refresh."
            } else {
                "The device is not ready. Reconnect it, then refresh."
            };
            return Device {
                name: found.model.clone().unwrap_or_else(|| found.serial.clone()),
                id: found.serial,
                kind,
                detail: Some(found.state),
                host,
                trust: Trust::Unknown,
                trust_note: Some(why.to_string()),
                ready: false,
            };
        }
        let serial = found.serial.as_str();
        let name = if emulator {
            self.run
                .run("adb", &["-s", serial, "emu", "avd", "name"])
                .filter(|out| out.ok)
                .and_then(|out| parse_avd_name(&out.stdout))
        } else {
            None
        }
        .or_else(|| found.model.clone())
        .unwrap_or_else(|| serial.to_string());
        let detail = self
            .run
            .run(
                "adb",
                &["-s", serial, "shell", "getprop", "ro.build.version.sdk"],
            )
            .filter(|out| out.ok)
            .and_then(|out| parse_api_level(&out.stdout));
        let (trust, trust_note) = match ca {
            Some(ca) => android_trust(self.run, ca, serial),
            None => note(Trust::Unknown, "Create a certificate first."),
        };
        Device {
            id: found.serial.clone(),
            kind,
            name,
            detail,
            host,
            trust,
            trust_note,
            ready: true,
        }
    }
}

pub fn list(login_path: Option<String>) -> DeviceList {
    let home = std::env::var_os("HOME").map(PathBuf::from);
    let run = SystemRunner {
        path: tool_path(login_path, home.as_deref()),
    };
    Discovery {
        run: &run,
        home: home.as_deref(),
        mac: cfg!(target_os = "macos"),
    }
    .list()
}

/// Opens the security settings on an Android device, where the user installs the CA they copied to Download.
pub fn open_android_security(login_path: Option<String>, serial: &str) -> Result<(), String> {
    if !crate::cli::valid_serial(serial) {
        return Err("That is not a device serial.".to_string());
    }
    let home = std::env::var_os("HOME").map(PathBuf::from);
    let run = SystemRunner {
        path: tool_path(login_path, home.as_deref()),
    };
    match run.run(
        "adb",
        &[
            "-s",
            serial,
            "shell",
            "am",
            "start",
            "-a",
            "android.settings.SECURITY_SETTINGS",
        ],
    ) {
        Some(out) if out.ok => Ok(()),
        Some(_) => Err("The device did not open its security settings.".to_string()),
        None => Err("adb was not found. Install Android platform-tools.".to_string()),
    }
}

#[tauri::command]
pub async fn list_devices(
    state: tauri::State<'_, crate::state::AppState>,
) -> Result<DeviceList, String> {
    let login_path = state.login_path();
    tauri::async_runtime::spawn_blocking(move || list(login_path))
        .await
        .map_err(|_| "The task stopped unexpectedly.".to_string())
}

#[tauri::command]
pub async fn open_android_security_settings(
    state: tauri::State<'_, crate::state::AppState>,
    serial: String,
) -> Result<(), String> {
    let login_path = state.login_path();
    tauri::async_runtime::spawn_blocking(move || open_android_security(login_path, &serial))
        .await
        .map_err(|_| "The task stopped unexpectedly.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    const FP: &str = "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF";

    /// Answers by the joined command line; anything else could not start.
    struct Fake(HashMap<String, Output>);

    impl Fake {
        fn new(entries: &[(&str, bool, &str)]) -> Self {
            Fake(
                entries
                    .iter()
                    .map(|(line, ok, out)| {
                        (
                            (*line).to_string(),
                            Output {
                                ok: *ok,
                                stdout: (*out).to_string(),
                            },
                        )
                    })
                    .collect(),
            )
        }
    }

    impl Runner for Fake {
        fn run(&self, program: &str, args: &[&str]) -> Option<Output> {
            self.0
                .get(&format!("{program} {}", args.join(" ")))
                .cloned()
        }
    }

    fn ca(dir: &Path) -> Ca {
        Ca {
            file: dir.join("rootCA.pem"),
            sha256: FP.to_string(),
            android_hash: Some("a1b2c3d4".to_string()),
        }
    }

    #[test]
    fn reads_adb_devices() {
        let text = "List of devices attached\n\
            * daemon started successfully\n\
            emulator-5554          device product:sdk_gphone64_arm64 model:sdk_gphone64_arm64 device:emu64a transport_id:1\n\
            R58N123ABC             unauthorized usb:1-1 transport_id:2\n\
            \n";
        let found = parse_adb_devices(text);
        assert_eq!(found.len(), 2);
        assert!(found[0].is_emulator());
        assert_eq!(found[0].model.as_deref(), Some("sdk gphone64 arm64"));
        assert_eq!(found[1].state, "unauthorized");
        assert!(!found[1].is_emulator());
        assert!(parse_adb_devices("List of devices attached\n-evil device\n").is_empty());
    }

    #[test]
    fn reads_small_outputs() {
        assert_eq!(
            parse_avd_name("Pixel_8_API_35\r\nOK\r\n").as_deref(),
            Some("Pixel 8 API 35")
        );
        assert_eq!(parse_api_level("35\n").as_deref(), Some("API 35"));
        assert_eq!(parse_api_level("error: closed"), None);
        assert_eq!(
            parse_fingerprint(&format!(
                "SHA256 Fingerprint={}\n",
                "01:23:45:67:89:AB:CD:EF".repeat(4).trim_end_matches(':')
            ))
            .as_deref(),
            Some(FP)
        );
        assert_eq!(
            parse_fingerprint(&format!("sha256 Fingerprint={}", FP.to_lowercase())).as_deref(),
            Some(FP)
        );
        assert_eq!(parse_fingerprint("unable to load certificate"), None);
        assert_eq!(
            parse_subject_hash("A1B2C3D4\n").as_deref(),
            Some("a1b2c3d4")
        );
        assert_eq!(parse_subject_hash("nope"), None);
    }

    #[test]
    fn reads_the_ca_from_mkcert() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("rootCA.pem"), "pem").unwrap();
        let root = dir.path().to_str().unwrap();
        let file = dir.path().join("rootCA.pem");
        let file = file.to_str().unwrap();
        let fake = Fake::new(&[
            ("mkcert -CAROOT", true, &format!("{root}\n")),
            (
                &format!("openssl x509 -noout -fingerprint -sha256 -in {file}"),
                true,
                &format!("sha256 Fingerprint={FP}"),
            ),
            (
                &format!("openssl x509 -noout -subject_hash_old -in {file}"),
                true,
                "a1b2c3d4\n",
            ),
        ]);
        assert_eq!(read_ca(&fake), Some(ca(dir.path())));
        assert_eq!(read_ca(&Fake::new(&[])), None, "no mkcert means no CA");
    }

    #[test]
    fn simulator_trust_comes_from_its_store() {
        let dir = tempfile::tempdir().unwrap();
        let store = simulator_trust_store(dir.path(), "AAAA-1111");
        assert_eq!(
            ios_trust(&Fake::new(&[]), &ca(dir.path()), &store).0,
            Trust::NotInstalled
        );
        std::fs::create_dir_all(store.parent().unwrap()).unwrap();
        std::fs::write(&store, "db").unwrap();
        let line = format!(
            "sqlite3 -readonly {} SELECT hex(sha256) FROM tsettings;",
            store.display()
        );
        let with = |out: &str| Fake::new(&[(&line, true, out)]);
        assert_eq!(
            ios_trust(&with(&format!("AA\n{FP}\n")), &ca(dir.path()), &store).0,
            Trust::Trusted
        );
        assert_eq!(
            ios_trust(&with("AA\n"), &ca(dir.path()), &store).0,
            Trust::NotInstalled
        );
        assert_eq!(
            ios_trust(&Fake::new(&[]), &ca(dir.path()), &store).0,
            Trust::Unknown
        );
    }

    #[test]
    fn android_trust_is_read_when_the_device_allows_it() {
        let dir = tempfile::tempdir().unwrap();
        let list = "adb -s emulator-5554 shell ls /data/misc/user/0/cacerts-added";
        let copied = "adb -s emulator-5554 shell ls /sdcard/Download/tempo-dev-ca.pem";
        let state = |entries: &[(&str, bool, &str)]| {
            android_trust(&Fake::new(entries), &ca(dir.path()), "emulator-5554")
        };
        assert_eq!(
            state(&[(list, true, "a1b2c3d4.0\nffff0000.0\n")]).0,
            Trust::Trusted
        );
        assert_eq!(
            state(&[(list, true, "ffff0000.0\n")]).0,
            Trust::NotInstalled
        );
        let (trust, why) = state(&[(list, false, ""), (copied, true, ANDROID_CA_PATH)]);
        assert_eq!(trust, Trust::Unknown);
        assert!(why.unwrap().contains("Download"));
        let (trust, why) = state(&[(list, false, "")]);
        assert_eq!(trust, Trust::Unknown);
        assert!(why.unwrap().contains("can't be read"));
    }

    #[test]
    fn mac_trust_needs_the_keychain_and_the_trust_setting() {
        let dir = tempfile::tempdir().unwrap();
        let find = "security find-certificate -a -c mkcert -Z";
        let verify = format!(
            "security verify-cert -c {} -L -q",
            dir.path().join("rootCA.pem").display()
        );
        let has = format!("SHA-256 hash: {FP}\nSHA-1 hash: 00\n");
        let state =
            |entries: &[(&str, bool, &str)]| mac_trust(&Fake::new(entries), &ca(dir.path())).0;
        assert_eq!(
            state(&[(find, true, &has), (&verify, true, "")]),
            Trust::Trusted
        );
        assert_eq!(
            state(&[(find, true, &has), (&verify, false, "")]),
            Trust::InstalledNotTrusted
        );
        assert_eq!(
            state(&[(find, true, "SHA-256 hash: 00\n")]),
            Trust::NotInstalled
        );
        assert_eq!(state(&[]), Trust::Unknown);
    }

    #[test]
    fn lists_android_devices_with_their_host_and_problems() {
        let fake = Fake::new(&[
            (
                "adb devices -l",
                true,
                "List of devices attached\nemulator-5554 device model:sdk_gphone64\nR58N unauthorized usb:1\n",
            ),
            ("adb -s emulator-5554 emu avd name", true, "Pixel_8\nOK\n"),
            ("adb -s emulator-5554 shell getprop ro.build.version.sdk", true, "35\n"),
        ]);
        let list = Discovery {
            run: &fake,
            home: None,
            mac: false,
        }
        .list();
        assert!(!list.has_ca);
        assert_eq!(list.problems, Vec::<String>::new());
        assert_eq!(list.devices.len(), 2);
        let emulator = &list.devices[0];
        assert_eq!(emulator.kind, DeviceKind::AndroidEmulator);
        assert_eq!(emulator.name, "Pixel 8");
        assert_eq!(emulator.detail.as_deref(), Some("API 35"));
        assert_eq!(emulator.host.as_deref(), Some("10.0.2.2"));
        assert_eq!(emulator.trust, Trust::Unknown);
        let phone = &list.devices[1];
        assert_eq!(phone.kind, DeviceKind::AndroidDevice);
        assert_eq!(phone.host, None, "a USB device uses the network address");
        assert!(phone
            .trust_note
            .as_deref()
            .unwrap()
            .contains("USB debugging"));
        assert!(emulator.ready && !phone.ready);
    }

    #[test]
    fn missing_tools_are_problems_not_an_empty_list() {
        let list = Discovery {
            run: &Fake::new(&[]),
            home: None,
            mac: true,
        }
        .list();
        assert_eq!(
            list.devices.len(),
            1,
            "the Mac's browsers are always listed"
        );
        assert_eq!(list.devices[0].kind, DeviceKind::Browsers);
        assert_eq!(list.problems.len(), 2);
        assert!(list.problems[0].contains("xcrun"));
        assert!(list.problems[1].contains("adb"));
        let off_mac = Discovery {
            run: &Fake::new(&[]),
            home: None,
            mac: false,
        }
        .list();
        assert!(off_mac.devices.is_empty());
        assert_eq!(off_mac.problems.len(), 1);
    }

    #[test]
    fn refuses_a_serial_that_could_be_a_flag() {
        assert!(open_android_security(None, "-evil").is_err());
    }
}
