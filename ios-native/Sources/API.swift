import Foundation

/// Talks to the live shop. Every screen reads from here.
enum API {
    static let base = URL(string: "https://www.superyoulb.com")!

    static func url(_ path: String) -> URL {
        URL(string: path.hasPrefix("http") ? path : base.absoluteString + path)!
    }

    static func get<T: Decodable>(_ path: String, as: T.Type = T.self) async throws -> T {
        var req = URLRequest(url: url(path))
        req.setValue("SuperYou-iOS", forHTTPHeaderField: "X-Client")
        let (data, res) = try await URLSession.shared.data(for: req)
        if let h = res as? HTTPURLResponse, h.statusCode >= 400 { throw APIError.status(h.statusCode) }
        return try JSONDecoder().decode(T.self, from: data)
    }

    static func post<T: Decodable>(_ path: String, body: [String: Any], as: T.Type = T.self) async throws -> T {
        var req = URLRequest(url: url(path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("SuperYou-iOS", forHTTPHeaderField: "X-Client")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONDecoder().decode(T.self, from: data)
    }

    static func home() async throws -> Home { try await getSaving("/api/app/v1/home") }
    static func config() async throws -> Config { try await getSaving("/api/app/v1/config") }

    /// The last home screen / settings this phone received, so the app opens instantly and then refreshes.
    static func savedHome() -> Home? { saved("/api/app/v1/home") }
    static func savedConfig() -> Config? { saved("/api/app/v1/config") }

    private static func savedFile(_ path: String) -> URL {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        return dir.appendingPathComponent("api-" + path.replacingOccurrences(of: "/", with: "_") + ".json")
    }
    private static func saved<T: Decodable>(_ path: String) -> T? {
        guard let d = try? Data(contentsOf: savedFile(path)) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
    private static func getSaving<T: Decodable>(_ path: String) async throws -> T {
        var req = URLRequest(url: url(path))
        req.setValue("SuperYou-iOS", forHTTPHeaderField: "X-Client")
        let (data, res) = try await URLSession.shared.data(for: req)
        if let h = res as? HTTPURLResponse, h.statusCode >= 400 { throw APIError.status(h.statusCode) }
        let v = try JSONDecoder().decode(T.self, from: data)
        try? data.write(to: savedFile(path), options: .atomic)
        return v
    }
    static func product(_ slug: String) async throws -> Product { try await get("/api/app/v1/product/\(slug.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? slug)") }
    static func products(_ query: String, page: Int = 1) async throws -> ProductPage { try await get("/api/app/v1/products?\(query)&page=\(page)") }
    static func videos(_ slug: String) async throws -> VideoList { try await get("/api/app/v1/videos?slug=\(slug.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? slug)") }

    /// Shared config, loaded once per launch.
    @MainActor static var cachedConfig: Config?
    @MainActor static func sharedConfig() async -> Config? {
        if let c = cachedConfig { return c }
        if let fresh = try? await config() { cachedConfig = fresh } else { cachedConfig = savedConfig() }
        return cachedConfig
    }

    /// POST with an Encodable body; returns the raw status and data (for screens that show server messages).
    static func send(_ path: String, method: String = "POST", body: [String: Any]?, timeout: TimeInterval = 90) async throws -> (Int, Data) {
        var req = URLRequest(url: url(path))
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("SuperYou-iOS", forHTTPHeaderField: "X-Client")
        req.timeoutInterval = timeout
        if let b = body { req.httpBody = try JSONSerialization.data(withJSONObject: b) }
        let (data, res) = try await URLSession.shared.data(for: req)
        return ((res as? HTTPURLResponse)?.statusCode ?? 0, data)
    }
}

enum APIError: LocalizedError {
    case status(Int)
    var errorDescription: String? { if case .status(let c) = self { return "The shop answered \(c). Please try again." }; return nil }
}

/// Turns a shop link (/collections/…, /shop/?…) into a product-list query for the app.
func query(fromHref href: String) -> String {
    guard let comps = URLComponents(string: href.hasPrefix("http") ? href : "https://x" + href) else { return "" }
    var items = comps.queryItems ?? []
    let path = comps.path
    if path.hasPrefix("/collections/") {
        let key = path.dropFirst("/collections/".count).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        items.append(URLQueryItem(name: "collection", value: key))
    } else if path.hasPrefix("/brands/") {
        items.append(URLQueryItem(name: "brand", value: String(path.dropFirst("/brands/".count)).trimmingCharacters(in: CharacterSet(charactersIn: "/"))))
    }
    var c = URLComponents(); c.queryItems = items
    return c.percentEncodedQuery ?? ""
}

func money(_ v: Double) -> String { v == v.rounded() ? "$\(Int(v))" : String(format: "$%.2f", v) }
