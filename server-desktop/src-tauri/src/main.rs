#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};

struct Procs {
  server: Option<Child>,
  tunnel: Option<Child>,
  running: bool,
}

struct AppState(Arc<Mutex<Procs>>);

fn find_tunnel_url(line: &str) -> Option<String> {
  for word in line.split_whitespace() {
    let w = word.trim_matches(|c: char| c == '|' || c == '+' || c == '-');
    if w.starts_with("https://") && (w.contains("trycloudflare.com") || w.contains("ngrok")) {
      return Some(w.to_string());
    }
  }
  None
}

#[tauri::command]
fn start_server(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<(), String> {
  let mut procs = state.0.lock().unwrap();
  if procs.running { return Err("Ya está corriendo".into()); }

  // Node server
  let mut server = Command::new("cmd")
    .args(["/C", "npm.cmd", "run", "start"])
    .current_dir(&path)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("No se pudo iniciar Node: {e}"))?;

  let app1 = app.clone();
  if let Some(out) = server.stdout.take() {
    std::thread::spawn(move || {
      for line in BufReader::new(out).lines().flatten() {
        app1.emit("log", &line).ok();
      }
    });
  }
  let app2 = app.clone();
  if let Some(err) = server.stderr.take() {
    std::thread::spawn(move || {
      for line in BufReader::new(err).lines().flatten() {
        app2.emit("log", &line).ok();
      }
    });
  }

  // Cloudflared tunnel
  let tunnel_res = Command::new("cloudflared")
    .args(["tunnel", "--url", "http://localhost:8787"])
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn();

  match tunnel_res {
    Ok(mut tunnel) => {
      let app3 = app.clone();
      if let Some(err) = tunnel.stderr.take() {
        std::thread::spawn(move || {
          for line in BufReader::new(err).lines().flatten() {
            if let Some(url) = find_tunnel_url(&line) {
              app3.emit("tunnel-url", &url).ok();
            }
            app3.emit("tunnel-log", &line).ok();
          }
        });
      }
      procs.tunnel = Some(tunnel);
    }
    Err(e) => {
      app.emit("log", format!("⚠ cloudflared no encontrado: {e}. Instalalo desde developers.cloudflare.com")).ok();
    }
  }

  procs.server = Some(server);
  procs.running = true;
  app.emit("status", "running").ok();
  Ok(())
}

#[tauri::command]
fn stop_server(state: State<'_, AppState>, app: AppHandle) -> Result<(), String> {
  let mut procs = state.0.lock().unwrap();
  if let Some(mut p) = procs.server.take() { p.kill().ok(); }
  if let Some(mut p) = procs.tunnel.take() { p.kill().ok(); }
  procs.running = false;
  app.emit("status", "stopped").ok();
  app.emit("tunnel-url", "").ok();
  Ok(())
}

#[tauri::command]
fn is_running(state: State<'_, AppState>) -> bool {
  state.0.lock().unwrap().running
}

fn main() {
  let state = AppState(Arc::new(Mutex::new(Procs {
    server: None,
    tunnel: None,
    running: false,
  })));
  let state_arc = state.0.clone();

  tauri::Builder::default()
    .manage(state)
    .invoke_handler(tauri::generate_handler![start_server, stop_server, is_running])
    .on_window_event(move |_window, event| {
      if let tauri::WindowEvent::Destroyed = event {
        let mut procs = state_arc.lock().unwrap();
        if let Some(mut p) = procs.server.take() { p.kill().ok(); }
        if let Some(mut p) = procs.tunnel.take() { p.kill().ok(); }
      }
    })
    .run(tauri::generate_context!())
    .expect("error running wasteland server");
}
