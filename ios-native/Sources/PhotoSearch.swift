import SwiftUI
import PhotosUI

// Search by photo, like the camera button in the website's search bar: the shopper snaps or picks a photo of a product
// (box, bottle, label or barcode); the shop reads it and finds the product. The picture isn't stored.

extension API {
    /// A full product code or barcode: the product's slug, if the shop has it.
    static func exactProduct(_ q: String) async -> String? {
        guard q.count >= 4, let e = q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        struct R: Decodable { let redirect: String? }
        guard let r = try? await get("/api/search/suggest?q=\(e)", as: R.self), let to = r.redirect, to.hasPrefix("/products/") else { return nil }
        return to.dropFirst("/products/".count).split(separator: "/").first.map(String.init)
    }
}

struct PhotoHit: Decodable, Identifiable, Hashable {
    let slug: String; let name: String; let brand: String; let price: Double; let image: String?; let inStock: Bool?; var variantCount: Int? = nil
    var id: String { slug }
}
private struct PhotoAnswer: Decodable {
    struct Seen: Decodable { let brand: String; let product: String; let variant: String }
    let seen: Seen?; let products: [PhotoHit]?; let query: String?; let error: String?
}

struct PhotoSearchView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var pick: PhotosPickerItem?
    @State private var camera = false
    @State private var busy = false
    @State private var answer: PhotoAnswer?
    @State private var err: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("Take or choose a photo of the product: the box, bottle, label or barcode. We'll find it in the shop. The photo isn't stored.")
                        .font(.footnote).foregroundStyle(.secondary)
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        Button { camera = true } label: { Label("Take a photo", systemImage: "camera") }
                    }
                    PhotosPicker(selection: $pick, matching: .images) { Label("Choose from Photos", systemImage: "photo") }
                }
                if busy { HStack { Spacer(); ProgressView("Reading your photo…"); Spacer() } }
                if let e = err { Text(e).foregroundStyle(Color(hex: "#b42318")) }
                if let a = answer {
                    if let s = a.seen {
                        Section("We see") { Text([s.brand, s.product, s.variant].filter { !$0.isEmpty }.joined(separator: " · ")) }
                    }
                    let hits = a.products ?? []
                    Section(hits.isEmpty ? "No match in the shop" : "In the shop") {
                        ForEach(hits) { h in
                            NavigationLink { ProductView(slug: h.slug) } label: {
                                HStack(spacing: 12) {
                                    RemoteImage(url: h.image ?? "", maxPixels: 200).frame(width: 52, height: 52)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(h.brand.uppercased()).font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
                                        Text(h.name).font(.subheadline).lineLimit(2)
                                        Text(h.inStock == false ? "Sold out" : ((h.variantCount ?? 1) > 1 ? "From " : "") + money(h.price)).font(.caption.bold())
                                    }
                                }
                            }
                        }
                        if hits.isEmpty, let q = a.query, !q.isEmpty {
                            NavigationLink { ProductListView(title: "“\(q)”", query: "q=\(q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")") } label: { Text("Search the shop for “\(q)”") }
                        }
                    }
                }
            }
            .navigationTitle("Search by photo").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            .onChange(of: pick) { _, item in
                Task { if let item, let d = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: d) { await find(img) } }
            }
            .fullScreenCover(isPresented: $camera) { CameraPicker { img in Task { await find(img) } }.ignoresSafeArea() }
        }
    }

    private func find(_ img: UIImage) async {
        busy = true; err = nil; answer = nil; defer { busy = false }
        // Longest side at most 1400 px, JPEG 80%: enough to read a label or a barcode.
        let m = max(img.size.width, img.size.height), k = m > 1400 ? 1400 / m : 1
        let size = CGSize(width: (img.size.width * k).rounded(), height: (img.size.height * k).rounded())
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        let small = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let j = small.jpegData(compressionQuality: 0.8) else { err = "Couldn't read that photo."; return }
        do {
            let (_, data) = try await API.send("/api/search/photo", body: ["image": "data:image/jpeg;base64," + j.base64EncodedString()])
            let a = try JSONDecoder().decode(PhotoAnswer.self, from: data)
            if let e = a.error { err = e } else { answer = a }
        } catch { err = "Something went wrong. Please try again." }
    }
}

/// The iPhone camera, for one photo.
struct CameraPicker: UIViewControllerRepresentable {
    let done: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController(); c.sourceType = .camera; c.delegate = context.coordinator; return c
    }
    func updateUIViewController(_ c: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ p: CameraPicker) { parent = p }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let img = info[.originalImage] as? UIImage { parent.done(img) }
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}
