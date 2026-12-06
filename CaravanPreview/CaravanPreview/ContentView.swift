//
//  ContentView.swift
//  CaravanPreview
//
//  Shows the live Caravan site (https://caravan.rajsureka03.workers.dev) for checking on iPhone / iPad / Mac.
//
//  iOS uses SFSafariViewController (real Safari): sign-in works there, including "Continue with Google",
//  which Google blocks inside embedded WKWebViews, and the login is shared with Safari on the device.
//  macOS keeps a WKWebView, with pop-up / new-window links (OAuth, target=_blank) opened in the same view.
//

import SwiftUI

let caravanURL = URL(string: "https://caravan.rajsureka03.workers.dev")!

struct ContentView: View {
    var body: some View {
        CaravanView(url: caravanURL)
            .ignoresSafeArea()
    }
}

#if os(iOS)
import SafariServices

struct CaravanView: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let cfg = SFSafariViewController.Configuration()
        cfg.barCollapsingEnabled = true
        let vc = SFSafariViewController(url: url, configuration: cfg)
        vc.dismissButtonStyle = .close
        return vc
    }
    func updateUIViewController(_ vc: SFSafariViewController, context: Context) {}
}
#else
import WebKit

struct CaravanView: NSViewRepresentable {
    let url: URL
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeNSView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()          // keep the sign-in between launches
        let web = WKWebView(frame: .zero, configuration: cfg)
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.isInspectable = true
        web.load(URLRequest(url: url))
        return web
    }
    func updateNSView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate {
        // window.open() and target=_blank (sign-in pop-ups): load them in the same view instead of dropping them
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
            return nil
        }
    }
}
#endif

#Preview("iPhone") {
    ContentView()
}
