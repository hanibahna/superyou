import SwiftUI
import WebKit

/// A small in-app web view (YouTube players, video calls, pages).
struct WebView: UIViewRepresentable {
    let url: URL
    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: c)
        w.isOpaque = false
        w.backgroundColor = .black
        w.load(URLRequest(url: url))
        return w
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

/// YouTube player. YouTube refuses embeds that arrive without the website they're shown on (error 153),
/// which is what a bare in-app web view sends; so the player is placed in a small page served as superyoulb.com,
/// with the shop as its origin and referrer, the same way the website shows it.
struct YouTubePlayer: UIViewRepresentable {
    let id: String
    var cc = ""
    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        let w = WKWebView(frame: .zero, configuration: c)
        w.isOpaque = false
        w.backgroundColor = .black
        w.scrollView.isScrollEnabled = false
        load(w)
        return w
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
    private func load(_ w: WKWebView) {
        let site = "https://www.superyoulb.com"
        let safeId = id.filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
        var src = "https://www.youtube-nocookie.com/embed/\(safeId)?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=\(site)"
        if !cc.isEmpty { src += "&cc_load_policy=1&cc_lang_pref=\(cc)&hl=\(cc)" }
        let html = """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
        <meta name="referrer" content="strict-origin-when-cross-origin">
        <style>html,body{margin:0;height:100%;background:#000}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style></head>
        <body><iframe src="\(src)" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>
        """
        w.loadHTMLString(html, baseURL: URL(string: site + "/"))
    }
}
