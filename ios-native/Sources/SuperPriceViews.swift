import SwiftUI
import PhotosUI

// SuperPrice and SuperPrime in the app, matching the website:
// - grids show the usual price; the product page reveals the SuperPrice (usual price struck, new price, −$ · %)
// - the "SuperPrice Guaranteed" card compares every shop, or shows "No lower price found online" with a LIVE price watch
// - SuperPrime is chosen at checkout: free trial, join for a month, or already a member.

private let plum = Color(hex: "#9b2c50")
private let mark = Color(hex: "#c0587a")
private let pinkSoft = Color(hex: "#fdecef")
private let pinkLine = Color(hex: "#f3c4d2")
private let okGreen = Color(hex: "#046c4e")
private let okSoft = Color(hex: "#e6f4ee")

private func pct(_ x: Double) -> String { String(format: "%.1f%%", (x * 1000).rounded() / 10) }

/// The round "S" mark.
struct SMark: View {
    var size: CGFloat = 16
    var body: some View {
        Text("S").font(.system(size: size * 0.56, weight: .black)).foregroundStyle(.white)
            .frame(width: size, height: size).background(mark, in: Circle())
    }
}

/// Small pill on product cards: this product has a SuperPrice.
struct SuperPricePill: View {
    var body: some View {
        HStack(spacing: 3) { SMark(size: 12); Text("SuperPrice").font(.system(size: 10, weight: .bold)) }
            .foregroundStyle(plum).padding(.horizontal, 6).padding(.vertical, 3).background(pinkSoft, in: Capsule())
    }
}

/// Product page price: the usual price first, then the SuperPrice comes off it.
struct SuperPriceTag: View {
    let was: Double; let price: Double
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        let off = was - price
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(money(was)).font(.display(on ? 17 : 22)).strikethrough(on, color: mark).foregroundStyle(on ? .secondary : Color.ink)
                if on { Text(money(price)).font(.display(24)).foregroundStyle(plum).transition(.scale.combined(with: .opacity)) }
            }
            if on {
                HStack(spacing: 5) { SMark(); Text("SuperPrice −\(money(off)) · \(pct(off / was))").font(.footnote.bold()) }
                    .foregroundStyle(plum).padding(.horizontal, 10).padding(.vertical, 5).background(pinkSoft, in: Capsule())
                    .transition(.scale.combined(with: .opacity))
            } else {
                HStack(spacing: 6) { ProgressView().controlSize(.mini); Text("Checking other shops…").font(.caption).foregroundStyle(.secondary) }
            }
        }
        .animation(.spring(duration: 0.5), value: on)
        .task(id: price) {
            on = false
            if !reduceMotion { try? await Task.sleep(for: .seconds(1.1)) }
            on = true
            if !reduceMotion { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
        }
    }
}

/// "SuperPrice Guaranteed": who we compared with. A cheaper shop is matched (no extra % below); a gift comes with a claim.
struct SuperPriceCard: View {
    let sp: SuperPrice; let price: Double; let cfg: Config.SuperPriceCfg?
    @State private var stage = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                SMark(); Text("SuperPrice Guaranteed").font(.subheadline.bold()).foregroundStyle(plum)
                if stage >= 2 { Image(systemName: "checkmark.circle.fill").foregroundStyle(okGreen).transition(.scale) }
            }
            if !sp.shops.isEmpty {
                ForEach(Array(sp.shops.enumerated()), id: \.offset) { i, s in shopRow(i, s) }
                if stage >= 2 {
                    HStack { Text("SuperYou").bold(); Spacer(); Text(money(price)).bold() }.font(.subheadline).padding(.top, 4)
                        .overlay(alignment: .top) { Rectangle().fill(pinkLine).frame(height: 1).offset(y: -2) }
                    beatLine
                }
            } else if let vs = sp.vs, let shop = sp.shop {
                Text("\(shop): \(money(vs))").font(.footnote).foregroundStyle(.secondary).strikethrough(sp.lowered)
                if stage >= 2 { Text("SuperYou: \(money(price))").font(.subheadline.bold()) }
            } else {
                NoCheaper(shops: cfg?.shops ?? [])
            }
            // Same explainer the website links to from its SuperPrice box.
            NavigationLink { SitePage(title: "SuperPrice", path: "/superprice/") } label: {
                Text("How SuperPrice works ›").font(.caption.bold()).foregroundStyle(plum)
            }.buttonStyle(.plain)
        }
        .padding(14)
        .background(LinearGradient(colors: [Color(hex: "#fff5f8"), .white], startPoint: .leading, endPoint: .trailing), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(pinkLine))
        .animation(.easeOut(duration: 0.35), value: stage)
        .task(id: price) {
            stage = 0
            if reduceMotion { stage = 2; return }
            try? await Task.sleep(for: .seconds(0.9)); stage = 1
            try? await Task.sleep(for: .seconds(0.4 + 0.28 * Double(min(sp.shops.count, 8)))); stage = 2
        }
    }

    @ViewBuilder func shopRow(_ i: Int, _ s: SuperPrice.Shop) -> some View {
        let d = s.price - price
        let before = sp.was ?? price
        let tookOff = sp.lowered && s.price <= before * 1.005
        VStack(alignment: .leading, spacing: 3) {
            HStack { Text(s.name).font(.footnote.weight(.semibold)); Spacer(); Text(money(s.price)).font(.footnote).strikethrough(stage >= 2 && d > 0.009, color: mark).foregroundStyle(.secondary) }
            if stage < 2 { ProgressView(value: 0.4).tint(mark).scaleEffect(y: 0.5) }
            else if d > 0.009 {
                HStack {
                    Text("Already cheaper here")
                        .font(.caption2.bold()).foregroundStyle(okGreen)
                        .padding(.horizontal, 6).padding(.vertical, 2).background(okSoft, in: Capsule())
                    Spacer()
                    Text("\(money(d)) less here · \(pct(d / s.price))").font(.caption2.bold()).foregroundStyle(okGreen)
                }.transition(.opacity.combined(with: .scale(scale: 0.9)))
            } else if tookOff {
                Text(d < -0.009 ? "Cheaper there → we lowered ours" : "Cheaper there → we matched it").font(.caption2.bold()).foregroundStyle(.white)
                    .padding(.horizontal, 6).padding(.vertical, 2).background(plum, in: Capsule())
            } else { Text("Same price").font(.caption2.bold()) }
        }
        .padding(6).background(i % 2 == 0 ? pinkSoft.opacity(0.5) : .clear, in: RoundedRectangle(cornerRadius: 8))
        .opacity(stage >= 1 ? 1 : 0).offset(y: stage >= 1 ? 0 : -6)
        .animation(.easeOut(duration: 0.3).delay(Double(i) * 0.28), value: stage)
    }

    var beatLine: some View {
        let beaten = sp.shops.filter { $0.price - price > 0.009 }
        let list = beaten.map { "\($0.name) by \(money($0.price - price)) (\(pct(($0.price - price) / $0.price)))" }.joined(separator: ", ")
        let status = sp.lowered ? (sp.partial ? "Lowered as far as this item allows." : "Cheaper elsewhere, so we matched it.") : ""
        return (Text(list.isEmpty ? (sp.lowered ? "✓ Matches the lowest price we found. " : "✓ Same as the best price we found. ") : "✓ Cheaper than \(list). ").bold().foregroundColor(okGreen) + Text("\(status) Checked every night.").foregroundColor(.secondary)).font(.caption)
    }
}

/// No shop sells it for less: each shop checked ticks off, then "No lower price found online".
struct NoCheaper: View {
    let shops: [String]
    @State private var n = 0
    @State private var all = false
    @State private var pulse = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        let list = all ? shops : Array(shops.prefix(12))
        let done = n > list.count
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                ZStack {
                    Circle().stroke(pinkLine, lineWidth: 4)
                    Circle().trim(from: 0, to: list.isEmpty ? 1 : CGFloat(min(n, list.count)) / CGFloat(list.count)).stroke(okGreen, style: StrokeStyle(lineWidth: 4, lineCap: .round)).rotationEffect(.degrees(-90))
                }.frame(width: 44, height: 44).animation(.linear(duration: 0.15), value: n)
                VStack(alignment: .leading, spacing: 4) {
                    Text(done ? "🏆 No lower price found online" : "Checking \(min(n, list.count))/\(list.count)…").font(.headline)
                    HStack(spacing: 6) {
                        HStack(spacing: 4) {
                            Circle().fill(.white).frame(width: 6, height: 6).opacity(pulse ? 0.3 : 1)
                            Text("LIVE").font(.system(size: 10, weight: .black))
                        }.foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 2).background(Color(hex: "#d92d20"), in: Capsule())
                        Text("price watch on \(shops.count) online shops").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            FlowChips(items: list, ticked: n)
            if !all && shops.count > 12 {
                Button("+\(shops.count - 12) more") { all = true }.font(.caption.bold()).foregroundStyle(plum)
            }
            if done {
                Text("✓ Found it cheaper at another Lebanese shop? We match the price and add a gift.").font(.footnote.bold()).foregroundStyle(.white)
                    .padding(10).frame(maxWidth: .infinity, alignment: .leading).background(okGreen, in: RoundedRectangle(cornerRadius: 10))
                    .transition(.scale.combined(with: .opacity))
            }
        }
        .animation(.spring(duration: 0.45), value: done)
        .task(id: list.count) {
            withAnimation(.easeInOut(duration: 0.8).repeatForever()) { pulse = true }
            if reduceMotion { n = list.count + 1; return }
            n = 0
            for i in 1...(list.count + 1) { try? await Task.sleep(for: .milliseconds(110)); n = i }
        }
    }
}

/// Shop names as wrapping chips; the first `ticked` turn green with a ✓.
struct FlowChips: View {
    let items: [String]; let ticked: Int
    var body: some View {
        WrapLayout(spacing: 6) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, name in
                HStack(spacing: 3) {
                    Text(i < ticked ? "✓" : "•").font(.caption2.bold())
                    Text(name).font(.caption2.weight(.medium))
                }
                .foregroundStyle(i < ticked ? okGreen : .secondary)
                .padding(.horizontal, 8).padding(.vertical, 4)
                .background(i < ticked ? okSoft : .white, in: Capsule())
                .overlay(Capsule().stroke(i < ticked ? Color(hex: "#bfe3d2") : pinkLine))
                .animation(.easeOut(duration: 0.25), value: ticked)
            }
        }
    }
}

/// Simple wrapping layout for chips.
struct WrapLayout: Layout {
    var spacing: CGFloat = 6
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 320
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x + z.width > w, x > 0 { x = 0; y += row + spacing; row = 0 }
            x += z.width + spacing; row = max(row, z.height)
        }
        return CGSize(width: w, height: y + row)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, row: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x + z.width > b.maxX, x > b.minX { x = b.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(z))
            x += z.width + spacing; row = max(row, z.height)
        }
    }
}

/// Checkout: SuperPrime — already a member, free trial, or join for a month (paid with the order).
struct PrimeChoice: View {
    let cfg: Config.Prime; let q: Quote.PrimeQ?
    @Binding var choice: String
    var body: some View {
        let member = q?.status == "trial" || q?.status == "active"
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "crown.fill").foregroundStyle(.white).frame(width: 30, height: 30).background(LinearGradient(colors: [mark, plum], startPoint: .topLeading, endPoint: .bottomTrailing), in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(cfg.name).font(.headline)
                    Text("Free delivery on every order from \(money(cfg.freeMin))\(cfg.unlimitedSuperPrice ? " · SuperPrice with no daily limit" : "")").font(.caption).foregroundStyle(.secondary)
                }
            }
            if member {
                Label("You're a \(cfg.name) member\(untilText)", systemImage: "checkmark.seal.fill").font(.footnote.bold()).foregroundStyle(okGreen)
            } else {
                let trialOk = q?.trialOk ?? cfg.promoLive
                if trialOk && cfg.trialMonths > 0 {
                    option("trial", "Free for \(cfg.trialMonths) \(cfg.trialMonths == 1 ? "month" : "months")", cfg.promoLive ? "Free trial, no minimum order" : "Free trial with this order")
                }
                option("join", "Join for \(money(cfg.monthlyPrice)) / month", "Added to this order; renew any time at checkout")
                if let y = cfg.yearlyPrice, y > 0 {
                    option("year", "A full year for \(money(y))", y < cfg.monthlyPrice * 12 ? "Save \(money(cfg.monthlyPrice * 12 - y)). Added to this order; never renews by itself" : "Added to this order; never renews by itself")
                }
                option("", "No thanks", nil)
                if !trialOk && cfg.trialMonths > 0 && !(q?.trialUsed ?? false) {
                    Text("Free \(cfg.trialMonths)-month trial with a first order of \(money(cfg.trialMinOrder)) or more.").font(.caption2).foregroundStyle(.secondary)
                }
                if q?.known != true { Text("Enter your mobile above so we can check if you're already a member.").font(.caption2).foregroundStyle(.secondary) }
            }
        }
    }
    var untilText: String {
        guard let u = q?.until, let d = ISO8601DateFormatter.full.date(from: u) ?? ISO8601DateFormatter().date(from: u) else { return "" }
        return " until \(d.formatted(.dateTime.day().month(.abbreviated)))"
    }
    func option(_ id: String, _ title: String, _ sub: String?) -> some View {
        Button { choice = id; UIImpactFeedbackGenerator(style: .light).impactOccurred() } label: {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: choice == id ? "largecircle.fill.circle" : "circle").foregroundStyle(choice == id ? plum : .secondary)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink)
                    if let s = sub { Text(s).font(.caption).foregroundStyle(.secondary) }
                }
                Spacer()
            }.contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
}

extension ISO8601DateFormatter {
    static let full: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
}


// MARK: - "Found it cheaper?" (same as the website's form)

/// What /api/superprice/check answers: an instant offer, "ours is already lower", or "our team will check".
struct CheaperResult: Decodable {
    let status: String?
    let error: String?
    let code: String?; let price: Double?; let was: Double?; let sent: Bool?
    let gift: Config.Gift?
    let theirs: Double?; let ours: Double?
    let waNumber: String?
}

/// The shopper pastes another Lebanese shop's link, or a screenshot of its product page, plus a WhatsApp number.
/// We check it right away: if it's cheaper we match the price and add a gift (Club points + free samples).
struct CheaperCheck: View {
    let productId: String
    let name: String
    let gift: Config.Gift?
    /// Several shades or sizes and none chosen yet.
    let mustChoose: Bool
    let word: String
    let onAdd: (String) -> Void
    let onChoose: (String) -> Void
    @AppStorage("sy.waPhone") private var phone = ""
    @State private var url = ""
    @State private var pick: PhotosPickerItem?
    @State private var shot: String?
    @State private var busy = false
    @State private var res: CheaperResult?
    @State private var err: String?

    private var giftLine: String {
        guard let g = gift else { return "" }
        return [g.points > 0 ? "\(g.points) Club points" : "", g.samples > 0 ? "a free pack of \(g.samples) samples" : ""].filter { !$0.isEmpty }.joined(separator: " + ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let r = res, r.status == "offer", let code = r.code {
                (Text("✓ Price matched: ").bold() + Text(money(r.price ?? 0)).bold() + Text("  ") + Text(money(r.was ?? 0)).strikethrough().foregroundColor(.secondary))
                    .font(.subheadline).foregroundStyle(okGreen)
                if let g = r.gift, g.points > 0 || g.samples > 0 {
                    Text("🎁 Your gift: \([g.points > 0 ? "\(g.points) Club points" : "", g.samples > 0 ? "a free pack of \(g.samples) samples" : ""].filter { !$0.isEmpty }.joined(separator: " + ")). The samples come with your order; the points are added when it's delivered.")
                        .font(.caption).padding(8).frame(maxWidth: .infinity, alignment: .leading).background(pinkSoft, in: RoundedRectangle(cornerRadius: 8))
                }
                (Text("Code ") + Text(code).font(.caption.monospaced().bold()) + Text(r.sent == true ? " is on its way to your WhatsApp. " : ". ") + Text("Valid 48 hours, for this product, with this WhatsApp number.")).font(.caption)
                Button(mustChoose ? "Keep my code and choose a \(word)" : "Add to bag with my SuperPrice") { mustChoose ? onChoose(code) : onAdd(code) }
                    .font(.subheadline.bold()).frame(maxWidth: .infinity).padding(10).foregroundStyle(.white).background(Color.ink, in: Capsule())
            } else if let r = res, r.status == "already" {
                Text("Good news: our price is already lower.").font(.subheadline.bold())
                Text("That shop lists it at \(money(r.theirs ?? 0)); ours is \(money(r.ours ?? 0)).").font(.caption)
                Button("Check another link") { reset() }.font(.caption.bold())
            } else if let r = res, r.status != nil {
                Text("Thanks! Our team is checking this one and will reply on WhatsApp shortly.").font(.subheadline.bold())
                Button {
                    let msg = "Hi, I found a lower price for \(name): \(url.isEmpty ? "(screenshot sent in the app)" : url)"
                    if let u = URL(string: "https://wa.me/\(r.waNumber ?? "96171512560")?text=\(msg.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")") { UIApplication.shared.open(u) }
                } label: { Label("Chat with us on WhatsApp", systemImage: "message").font(.subheadline.bold()).frame(maxWidth: .infinity).padding(10) }
                    .foregroundStyle(.white).background(Color(hex: "#25D366"), in: Capsule())
            } else {
                (Text("Found it cheaper? ").bold() + Text(giftLine.isEmpty ? "We match their price. " : "We match their price and add a gift: ") + Text(giftLine).bold() + Text(giftLine.isEmpty ? "" : ". ") + Text("Paste the other shop's link for \(name)."))
                    .font(.footnote)
                TextField("https://…", text: $url).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .padding(10).overlay(RoundedRectangle(cornerRadius: 8).stroke(pinkLine))
                HStack {
                    PhotosPicker(selection: $pick, matching: .images) {
                        HStack {
                            Image(systemName: "camera")
                            Text(shot == nil ? "Or upload a screenshot of their product page" : "Screenshot added ✓").lineLimit(1)
                            Spacer(minLength: 0)
                        }.font(.footnote).foregroundStyle(.secondary).padding(10)
                    }
                    if shot != nil { Button("Remove") { shot = nil; pick = nil }.font(.caption.bold()).padding(.trailing, 10) }
                }.overlay(RoundedRectangle(cornerRadius: 8).stroke(pinkLine, style: StrokeStyle(lineWidth: 1, dash: [4])))
                TextField("Your WhatsApp number", text: $phone).keyboardType(.phonePad).textContentType(.telephoneNumber)
                    .padding(10).overlay(RoundedRectangle(cornerRadius: 8).stroke(pinkLine))
                Text("We check the price right away and send your offer on WhatsApp. By sending, you agree to get this offer on WhatsApp.").font(.caption2).foregroundStyle(.secondary)
                if let e = err { Text(e).font(.caption).foregroundStyle(Color(hex: "#b42318")) }
                Button { Task { await send() } } label: {
                    Text(busy ? (shot != nil && url.isEmpty ? "Reading your screenshot…" : "Checking…") : "Check the price").font(.subheadline.bold()).frame(maxWidth: .infinity).padding(10)
                }
                .foregroundStyle(.white).background(Color.ink, in: Capsule()).disabled(busy || (url.isEmpty && shot == nil) || phone.count < 7).opacity(busy ? 0.6 : 1)
            }
        }
        .padding(12).background(.white, in: RoundedRectangle(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).stroke(pinkLine))
        .onChange(of: pick) { _, item in
            Task {
                guard let item, let d = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: d) else { return }
                shot = shrink(img)
            }
        }
    }

    private func reset() { res = nil; url = ""; shot = nil; pick = nil; err = nil }

    /// Longest side at most 1600 px, JPEG 85%: small enough to send, sharp enough to read the price.
    private func shrink(_ img: UIImage) -> String? {
        let m = max(img.size.width, img.size.height)
        let k = m > 1600 ? 1600 / m : 1
        let size = CGSize(width: (img.size.width * k).rounded(), height: (img.size.height * k).rounded())
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        let out = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let j = out.jpegData(compressionQuality: 0.85) else { return nil }
        return "data:image/jpeg;base64," + j.base64EncodedString()
    }

    private func send() async {
        busy = true; err = nil; defer { busy = false }
        var body: [String: Any] = ["productId": productId, "phone": phone, "consent": true]
        let link = url.trimmingCharacters(in: .whitespaces)
        if !link.isEmpty { body["url"] = link } else if let s = shot { body["image"] = s }
        do {
            let (_, data) = try await API.send("/api/superprice/check", body: body)
            let r = try JSONDecoder().decode(CheaperResult.self, from: data)
            if let e = r.error { err = e } else { res = r }
        } catch { err = "Something went wrong. Try again." }
    }
}
