import SwiftUI
import WebKit
import UniformTypeIdentifiers

@main
struct Game: App {
    var body: some Scene {
        WindowGroup {
            GameView().ignoresSafeArea().statusBarHidden()
        }
    }
}

struct GameView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(context.coordinator, forURLScheme: "vg")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.isOpaque = false
        view.backgroundColor = UIColor(named: "Background")
        #if DEBUG
        if #available(iOS 16.4, *) { view.isInspectable = true }
        #endif
        view.load(URLRequest(url: GameLoader.entry))
        return view
    }

    func makeCoordinator() -> GameLoader { GameLoader() }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

final class GameLoader: NSObject, WKURLSchemeHandler, WKNavigationDelegate, WKUIDelegate {
    static let entry = URL(string: "vg://localhost/index.html")!
    private let root = Bundle.main.resourceURL!.appendingPathComponent("game").resolvingSymlinksInPath()
    private var active = Set<ObjectIdentifier>()

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        decisionHandler(url?.scheme == "vg" && url?.host == "localhost" ? .allow : .cancel)
    }

    func webView(_ view: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let info = Bundle.main.infoDictionary
        let camera = info?["NSCameraUsageDescription"] != nil
        let mic = info?["NSMicrophoneUsageDescription"] != nil
        let allowed = (type == .camera && camera) || (type == .microphone && mic)
            || (type == .cameraAndMicrophone && camera && mic)
        decisionHandler(frame.isMainFrame && origin.protocol == "vg" && origin.host == "localhost"
            && allowed ? .prompt : .deny)
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        view.load(URLRequest(url: Self.entry))
    }

    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "localhost" else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let id = ObjectIdentifier(task)
        active.insert(id)
        let base = root
        DispatchQueue.global(qos: .userInitiated).async {
            let file = base.appendingPathComponent(url.path).standardizedFileURL.resolvingSymlinksInPath()
            let data = file.path.hasPrefix(base.path + "/") ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
            let mime = ["js": "text/javascript", "mjs": "text/javascript", "wasm": "application/wasm",
                        "css": "text/css", "json": "application/json", "html": "text/html"][file.pathExtension]
                ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            DispatchQueue.main.async {
                guard self.active.remove(id) != nil else { return }
                guard let data else {
                    task.didFailWithError(URLError(.fileDoesNotExist))
                    return
                }
                task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count,
                                            textEncodingName: nil))
                task.didReceive(data)
                task.didFinish()
            }
        }
    }

    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {
        active.remove(ObjectIdentifier(task))
    }
}
