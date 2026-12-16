import SwiftUI
import ImageIO
import UIKit
import CoreText

/// The website's look (Admin › Theme and Layout), cached so the app opens in the right colours.
/// Defaults match the live site: Noir & Rose colours with the "Pop" layout (Space Grotesk headings, pill buttons).
enum SiteTheme {
    static let d = UserDefaults.standard
    static var primary: String { d.string(forKey: "theme.primary") ?? "#111111" }
    static var ink: String { d.string(forKey: "theme.ink") ?? "#000000" }
    static var sale: String { d.string(forKey: "theme.sale") ?? "#c0587a" }
    static var background: String { d.string(forKey: "theme.background") ?? "#ffffff" }
    static var grotesk: Bool { (d.string(forKey: "theme.headingFont") ?? "grotesk") == "grotesk" }
    static var pill: Bool { (d.string(forKey: "theme.buttons") ?? "pill") == "pill" }

    /// Save the site's theme from the app config; returns true when something changed.
    @discardableResult static func apply(_ t: Config.Theme?) -> Bool {
        guard let t else { return false }
        let pairs: [(String, String?)] = [("theme.primary", t.primary), ("theme.ink", t.ink), ("theme.sale", t.sale), ("theme.background", t.background), ("theme.headingFont", t.headingFont), ("theme.buttons", t.buttons)]
        var changed = false
        for (k, v) in pairs where v != nil && !(v!.isEmpty) && d.string(forKey: k) != v { d.set(v, forKey: k); changed = true }
        return changed
    }

    /// Navigation titles in the heading font, like the website's page titles.
    static func styleNavigationBars() {
        guard grotesk else { return }
        func grot(_ size: CGFloat) -> UIFont { UIFont(name: "SpaceGrotesk-Bold", size: size) ?? .systemFont(ofSize: size, weight: .bold) }
        // Large titles stay in the system font: iOS 27 falls back to a typewriter face for custom large-title fonts.
        let large = UIFont.systemFont(ofSize: 34, weight: .bold), small = grot(17)
        let ink = UIColor(Color.ink)
        let look = UINavigationBarAppearance()
        look.configureWithDefaultBackground()
        look.largeTitleTextAttributes = [.font: large, .foregroundColor: ink]
        look.titleTextAttributes = [.font: small, .foregroundColor: ink]
        let edge = UINavigationBarAppearance()
        edge.configureWithTransparentBackground()
        edge.largeTitleTextAttributes = look.largeTitleTextAttributes
        edge.titleTextAttributes = look.titleTextAttributes
        let a = UINavigationBar.appearance()
        a.standardAppearance = look
        a.compactAppearance = look
        a.scrollEdgeAppearance = edge
        a.largeTitleTextAttributes = look.largeTitleTextAttributes
        a.titleTextAttributes = look.titleTextAttributes
    }

    /// Bundled Space Grotesk, registered once at launch.
    static func registerFonts() {
        for name in ["SpaceGrotesk-Bold", "SpaceGrotesk-Medium"] where UIFont(name: name, size: 12) == nil {
            if let url = Bundle.main.url(forResource: name, withExtension: "ttf") { CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil) }
        }
    }
}

extension Font {
    /// Headings in the website's heading font (Space Grotesk), falling back to the system font.
    static func display(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font {
        SiteTheme.grotesk ? .custom([.regular, .medium, .light, .thin, .ultraLight].contains(weight) ? "SpaceGrotesk-Medium" : "SpaceGrotesk-Bold", size: size) : .system(size: size, weight: weight)
    }
}

extension Color {
    /// Buttons and selected states: the site's primary colour.
    static var brand: Color { Color(hex: SiteTheme.primary) }
    /// Text.
    static var ink: Color { Color(hex: SiteTheme.ink) }
    /// Accents, sale prices and highlights: the site's rose.
    static var rose: Color { Color(hex: SiteTheme.sale) }
    /// Soft rose tint for chips and selected cards.
    static var blush: Color { Color(hex: SiteTheme.sale).opacity(0.14) }
    /// Tinted card background, as on the website's product cards.
    static var paper: Color { Color(hex: SiteTheme.sale).opacity(0.06) }
    static let indigoShip = Color(red: 0.216, green: 0.188, blue: 0.639)
    static let greenShip = Color(red: 0.016, green: 0.424, blue: 0.306)

    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces); if s.hasPrefix("#") { s.removeFirst() }
        let v = UInt64(s, radix: 16) ?? 0xf5f0eb
        self.init(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
    }
}

/// A product or banner photo: kept in memory and on disk, shrunk to the size it is shown at, and asked from the
/// shop at that size (?w=), so lists scroll smoothly and images don't download twice.
struct RemoteImage: View {
    let url: String
    var fit: ContentMode = .fit
    /// Largest side in pixels the picture is shown at (cards ~480, full-width banners and product photos ~1200).
    var maxPixels: CGFloat = 600
    @State private var image: UIImage?
    @State private var failed = false
    var body: some View {
        Group {
            if let i = image ?? ImageLoader.memory(for: source) {
                Image(uiImage: i).resizable().aspectRatio(contentMode: fit)
            } else if failed {
                Image(systemName: "photo").foregroundStyle(.secondary)
            } else {
                Color.paper
            }
        }
        .task(id: url) {
            failed = false
            guard let u = source else { image = nil; failed = !url.isEmpty; return }
            if let m = ImageLoader.memory(for: u) { image = m; return }
            image = nil
            if let i = await ImageLoader.shared.image(u, maxPixels: maxPixels) { image = i } else { failed = true }
        }
    }
    /// The shop's own photos (/img/…) come resized by the server to the width that is needed.
    private var source: URL? {
        guard var c = URLComponents(string: url), c.host != nil else { return nil }
        if (c.host ?? "").hasSuffix("superyoulb.com"), c.path.hasPrefix("/img/"), !(c.queryItems ?? []).contains(where: { $0.name == "w" }) {
            let w = [320, 480, 640, 800, 1200, 1600].first { CGFloat($0) >= maxPixels } ?? 1600
            c.queryItems = (c.queryItems ?? []) + [URLQueryItem(name: "w", value: String(w))]
        }
        return c.url
    }
}

/// Loads, shrinks and caches pictures once for the whole app.
actor ImageLoader {
    static let shared = ImageLoader()
    private static let cache: NSCache<NSURL, UIImage> = { let c = NSCache<NSURL, UIImage>(); c.totalCostLimit = 120 * 1024 * 1024; return c }()
    private let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.urlCache = URLCache(memoryCapacity: 16 * 1024 * 1024, diskCapacity: 400 * 1024 * 1024)
        c.requestCachePolicy = .returnCacheDataElseLoad // photos never change at the same address
        c.httpMaximumConnectionsPerHost = 6
        return URLSession(configuration: c)
    }()
    private var running: [URL: Task<UIImage?, Never>] = [:]

    nonisolated static func memory(for url: URL?) -> UIImage? { url.flatMap { cache.object(forKey: $0 as NSURL) } }

    func image(_ url: URL, maxPixels: CGFloat) async -> UIImage? {
        if let i = Self.cache.object(forKey: url as NSURL) { return i }
        if let t = running[url] { return await t.value }
        let session = self.session
        let t = Task.detached(priority: .userInitiated) { () -> UIImage? in
            guard let (data, _) = try? await session.data(from: url) else { return nil }
            return ImageLoader.downsample(data, maxPixels: maxPixels)
        }
        running[url] = t
        let img = await t.value
        running[url] = nil
        if let img { Self.cache.setObject(img, forKey: url as NSURL, cost: Int(img.size.width * img.size.height * img.scale * img.scale * 4)) }
        return img
    }

    /// Decodes straight to the displayed size (much less memory and work than a full-size photo).
    nonisolated static func downsample(_ data: Data, maxPixels: CGFloat) -> UIImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return UIImage(data: data) }
        let opts = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceShouldCacheImmediately: true,
                    kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: max(64, maxPixels)] as CFDictionary
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts) else { return UIImage(data: data) }
        return UIImage(cgImage: cg)
    }
}

/// "● Lebanon · 2–5 days" or "✈ USA · 10–14 days".
struct ShipBadge: View {
    let origin: String?; let shipFrom: String?; let daysMin: Int?; let daysMax: Int?
    var body: some View {
        let intl = origin == "international"
        let days = (daysMin != nil && daysMax != nil) ? "\(daysMin!)–\(daysMax!) days" : ""
        HStack(spacing: 4) {
            Image(systemName: intl ? "airplane" : "circle.fill").font(.system(size: intl ? 10 : 6))
            Text(intl ? "\(shipFrom ?? "Imported")" : "Lebanon").fontWeight(.semibold)
            if !days.isEmpty { Text("· \(days)") }
        }
        .font(.caption2)
        .padding(.horizontal, 8).padding(.vertical, 3)
        .foregroundStyle(intl ? Color.indigoShip : Color.greenShip)
        .background((intl ? Color(hex: "#eef2ff") : Color(hex: "#ecfdf3")), in: Capsule())
    }
}


/// Confetti burst with a success haptic, for reached goals (free delivery, order placed).
struct Confetti: View {
    @Binding var fire: Int
    @State private var pieces: [Piece] = []
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    struct Piece: Identifiable { let id = UUID(); let x: CGFloat; let dx: CGFloat; let rot: Double; let color: Color; let size: CGFloat; let delay: Double }
    var body: some View {
        GeometryReader { geo in
            ZStack {
                ForEach(pieces) { p in Drop(p: p, height: geo.size.height) }
            }
        }
        .allowsHitTesting(false)
        .onChange(of: fire) { _, _ in
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            guard !reduceMotion else { return }
            let colors: [Color] = [.rose, .ink, Color(hex: "#ffc2d4"), Color(hex: "#f6d365"), Color(hex: "#e48aa9")]
            pieces = (0..<70).map { i in Piece(x: .random(in: 0.05...0.95), dx: .random(in: -60...60), rot: .random(in: -540...540), color: colors[i % colors.count], size: .random(in: 6...11), delay: .random(in: 0...0.35)) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.6) { pieces = [] }
        }
    }
    struct Drop: View {
        let p: Piece; let height: CGFloat
        @State private var down = false
        var body: some View {
            GeometryReader { g in
                RoundedRectangle(cornerRadius: 2).fill(p.color).frame(width: p.size, height: p.size * 0.5)
                    .rotationEffect(.degrees(down ? p.rot : 0))
                    .position(x: g.size.width * p.x + (down ? p.dx : 0), y: down ? height + 20 : -10)
                    .opacity(down ? 0.2 : 1)
                    .onAppear { withAnimation(.easeIn(duration: 1.8).delay(p.delay)) { down = true } }
            }
        }
    }
}
