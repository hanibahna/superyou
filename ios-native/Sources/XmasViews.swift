import SwiftUI

/// Christmas mode, matching the website (pine, gold and ivory; Santa hat on the logo; snow).
/// Everything here shows only while the website's Christmas mode is on (config.xmas).
enum Xmas {
    static let pine0 = Color(hex: "#0b2018"), pine1 = Color(hex: "#163c2e"), pine2 = Color(hex: "#2e6049")
    static let gold = Color(hex: "#e8c06a"), goldLight = Color(hex: "#f7dc95"), ivory = Color(hex: "#fbf2df"), cranberry = Color(hex: "#a3202c")
    static var background: some ShapeStyle { RadialGradient(colors: [pine2, pine1, pine0], center: .top, startRadius: 10, endRadius: 520) }
}

/// The home page's main banner in December: today's advent door, the Christmas show and the daily bell contest.
struct XmasHero: View {
    let x: Config.Xmas
    @State private var top: [ContestRow] = []
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let a = x.advent {
                Text(x.newYear == true ? "HAPPY NEW YEAR" : "SUPERYOU ADVENT CALENDAR · 1–24 DECEMBER").font(.caption2.weight(.bold)).tracking(2).foregroundStyle(Xmas.gold)
                Text(a.title).font(.display(26)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                Text("Door \(a.day) is open: today's surprise is waiting.").font(.subheadline).foregroundStyle(.white.opacity(0.8))
                NavigationLink { SitePage(title: "Advent calendar", path: "/advent/") } label: {
                    Label("Open today's door", systemImage: "gift.fill").font(.subheadline.bold()).frame(maxWidth: .infinity).padding(.vertical, 13)
                        .background(Xmas.cranberry, in: Capsule()).overlay(Capsule().stroke(Xmas.gold.opacity(0.7))).foregroundStyle(.white)
                }
            } else {
                Text(x.newYear == true ? "HAPPY NEW YEAR" : "MERRY CHRISTMAS").font(.caption2.weight(.bold)).tracking(2).foregroundStyle(Xmas.gold)
                Text(x.newYear == true ? "Thank you for a wonderful season" : "Christmas at SuperYou").font(.display(26)).foregroundStyle(.white)
            }
            HStack(spacing: 10) {
                if x.show == true {
                    NavigationLink { SitePage(title: x.contest == true ? "Show & daily contest" : "Christmas show", path: x.contest == true ? "/?contest=1" : "/?dance=1") } label: {
                        Label(x.contest == true ? "Show & contest" : "Watch the show", systemImage: x.contest == true ? "trophy.fill" : "sparkles")
                            .font(.footnote.bold()).frame(maxWidth: .infinity).padding(.vertical, 11)
                            .background(LinearGradient(colors: [Xmas.goldLight, Xmas.gold], startPoint: .topLeading, endPoint: .bottomTrailing), in: Capsule()).foregroundStyle(Xmas.pine0)
                    }
                }
                NavigationLink { SitePage(title: "Christmas gifts", path: x.hunt == true && x.advent != nil ? "/advent/" : "/christmas/") } label: {
                    Label(x.hunt == true ? "Gift hunt" : "Gifts", systemImage: "gift").font(.footnote.bold()).frame(maxWidth: .infinity).padding(.vertical, 11)
                        .overlay(Capsule().stroke(.white.opacity(0.5))).foregroundStyle(.white)
                }
            }
            if x.contest == true {
                NavigationLink { SitePage(title: "Show & daily contest", path: "/?contest=1") } label: {
                    HStack(spacing: 10) {
                        Text("🏆").font(.title2)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("TODAY'S BELL CONTEST").font(.caption2.weight(.bold)).tracking(1.5).foregroundStyle(Xmas.gold)
                            Text(top.isEmpty ? "No scores yet today. Be the first!" : top.prefix(3).enumerated().map { ["🥇", "🥈", "🥉"][$0.offset] + " \($0.element.name) \($0.element.bells)" }.joined(separator: "  "))
                                .font(.footnote).foregroundStyle(.white.opacity(0.9)).lineLimit(1)
                        }
                        Spacer(minLength: 4)
                        Text("Play").font(.caption.bold()).padding(.horizontal, 12).padding(.vertical, 6).background(Xmas.gold, in: Capsule()).foregroundStyle(Xmas.pine0)
                    }.padding(12).background(.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 16)).overlay(RoundedRectangle(cornerRadius: 16).stroke(Xmas.gold.opacity(0.5)))
                }.buttonStyle(.plain)
            }
        }
        .padding(20)
        .background(Xmas.background, in: RoundedRectangle(cornerRadius: 24))
        .overlay(alignment: .topTrailing) { Text("🎄").font(.system(size: 44)).padding(14).opacity(0.9) }
        .overlay { SnowLayer(count: 26).clipShape(RoundedRectangle(cornerRadius: 24)).allowsHitTesting(false) }
        .padding(.horizontal)
        .task { if x.contest == true { top = (try? await API.get("/api/xmas/contest", as: ContestBoard.self))?.top ?? [] } }
    }
}

struct ContestRow: Codable { let name: String; let bells: Int }
struct ContestBoard: Codable { var on: Bool? = nil; var top: [ContestRow] = [] }

/// Gently falling snow, drawn on one canvas (cheap on battery). Decorative only.
struct SnowLayer: View {
    var count = 40
    @State private var flakes: [(x: Double, speed: Double, size: Double, drift: Double, phase: Double)] = []
    @Environment(\.accessibilityReduceMotion) private var reduce
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduce)) { tl in
            Canvas { ctx, size in
                let t = tl.date.timeIntervalSinceReferenceDate
                for f in flakes {
                    let y = (t * f.speed + f.phase).truncatingRemainder(dividingBy: size.height + 20) - 10
                    let x = f.x * size.width + sin(t * 0.6 + f.phase) * f.drift
                    ctx.fill(Path(ellipseIn: CGRect(x: x, y: y, width: f.size, height: f.size)), with: .color(.white.opacity(0.55)))
                }
            }
        }
        .onAppear { if flakes.isEmpty { flakes = (0..<count).map { _ in (Double.random(in: 0...1), Double.random(in: 14...34), Double.random(in: 2...4.5), Double.random(in: 4...14), Double.random(in: 0...600)) } } }
    }
}

/// "SuperYou" in the navigation bar with a little Santa hat, during Christmas mode.
struct XmasTitle: View {
    var body: some View {
        HStack(spacing: 2) {
            Text("SuperYou").font(.display(18)).foregroundStyle(Color.ink)
                .overlay(alignment: .topLeading) { Image("SantaHat").resizable().scaledToFit().frame(width: 20).rotationEffect(.degrees(-22)).offset(x: -10, y: -11) }
        }
    }
}
