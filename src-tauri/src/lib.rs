mod diff;
mod log_grep;
mod color_picker;
mod local_cli;

#[tauri::command]
fn save_binary_file(path: String, data: Vec<u8>) -> Result<(), String> {
    std::fs::write(&path, data).map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(log_grep::LogGrepState::default())
        .invoke_handler(tauri::generate_handler![
            diff::compute_text_diff,
            diff::read_file_for_diff,
            diff::pick_folder_for_diff,
            diff::scan_folder_for_diff,
            log_grep::grep_log_file,
            log_grep::grep_log_content,
            log_grep::pick_log_file,
            log_grep::open_log_file,
            log_grep::close_log_file,
            log_grep::search_log,
            log_grep::cancel_search,
            log_grep::get_lines,
            log_grep::get_search_results,
            log_grep::export_search_results,
            color_picker::start_eyedropper,
            color_picker::cancel_eyedropper,
            save_binary_file,
            local_cli::check_local_cli,
            local_cli::execute_local_cli,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

