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
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_runtime_info])
        .run(tauri::generate_context!())
        .expect("error while running PyCentric Budget");
}
