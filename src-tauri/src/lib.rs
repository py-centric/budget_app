#[tauri::command]
fn app_runtime_info() -> serde_json::Value {
    serde_json::json!({
        "app": "budget-app",
        "version": env!("CARGO_PKG_VERSION"),
        "runtime": "tauri-v2",
        "network_mode": "strict-offline",
        "offline_capable": true
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let result = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_runtime_info])
        .run(tauri::generate_context!());
    if let Err(error) = result {
        eprintln!("PyCentric Budget failed to start: {error}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::app_runtime_info;

    #[test]
    fn runtime_info_reports_strict_offline_posture() {
        let info = app_runtime_info();
        assert_eq!(info["app"], "budget-app");
        assert_eq!(info["runtime"], "tauri-v2");
        assert_eq!(info["network_mode"], "strict-offline");
        assert_eq!(info["offline_capable"], true);
        assert_eq!(info["version"], env!("CARGO_PKG_VERSION"));
    }

    #[test]
    fn runtime_info_contains_no_telemetry_endpoints() {
        let serialized = app_runtime_info().to_string();
        assert!(!serialized.contains("http"));
        assert!(!serialized.contains("telemetry"));
    }
}
