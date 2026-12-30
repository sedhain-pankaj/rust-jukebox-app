// ---------------------------------------------------------------------------
// SECRETS — loaded from the app's .env file via IPC
// ---------------------------------------------------------------------------
// .env lives next to the music/ directory (see get_app_env in main.rs) and
// is gitignored. The global is filled in shortly after page load; the
// consumer (delete.js) reads it at call time, well after the IPC
// round-trip completes.
//
// The YT_API_KEY is deliberately NOT fetched here anymore: the YouTube
// search itself moved to the Rust-side youtube_search IPC command, which
// reads the key from .env directly (the key no longer enters the webview).
var queue_clear_password = "";
var _appEnv = null;

function getAppEnv() {
  if (!_appEnv) {
    _appEnv = window.__TAURI__.core
      .invoke("get_app_env")
      .then(function (env) {
        queue_clear_password = env.QUEUE_CLEAR_PASSWORD || "";
        return env;
      })
      .catch(function (e) {
        console.error("could not load .env:", e);
        return {};
      });
  }
  return _appEnv;
}

// Kick off the load immediately (config.js is the first script).
getAppEnv();

// ---------------------------------------------------------------------------
// MEDIA SERVER URL HELPER
// ---------------------------------------------------------------------------
// On Linux, the webview's <video> element (GStreamer) can't load Tauri's
// asset:// URLs, so media is served by Rust's media_server.rs over plain
// HTTP. Rust picks a free candidate port (media_server::MEDIA_PORTS, random
// starting offset — the CSP has to enumerate every candidate since the CSP
// spec has no wildcard ports). mediaUrl() maps an absolute file path to
// that server's URL. (Thumbnails still use convertFileSrc — <img> works
// with asset URLs.)
//
// The chosen port arrives over IPC. Callers MUST await mediaBaseReady()
// before building URLs (see the Promise.all gates in songs.js / index.js).
var MEDIA_SERVER_BASE = null;
var _mediaBaseReady = null;

function mediaBaseReady() {
  if (!_mediaBaseReady) {
    _mediaBaseReady = window.__TAURI__.core
      .invoke("get_media_server_port")
      .then(function (port) {
        if (port) {
          MEDIA_SERVER_BASE = "http://127.0.0.1:" + port;
        } else {
          // 0 = the server failed to start (all candidate ports busy).
          console.error(
            "media server not running (all candidate ports busy) — video playback will fail",
          );
        }
      });
  }
  return _mediaBaseReady;
}

function mediaUrl(absolutePath) {
  // A URL path after the port must start with '/'. Linux absolute paths
  // already do ("/home/..."), but Windows drive paths don't ("C:/..."),
  // so prepend the slash there — otherwise the port parses as "1424C:".
  var path = encodeURI(absolutePath);
  if (path.charAt(0) !== "/") {
    path = "/" + path;
  }
  return MEDIA_SERVER_BASE + path;
}
