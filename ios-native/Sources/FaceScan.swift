import ARKit
import SceneKit
import SwiftUI
import UIKit

// Face ID-style SuperScan with the TrueDepth camera (same scanner as the website app version).
final class FaceScanViewController: UIViewController, ARSCNViewDelegate, ARSessionDelegate {
    var onFinish: (([String: Any]?) -> Void)?

    private let sceneView = ARSCNView()
    private let label = UILabel()
    private let percent = UILabel()
    private var ticks: [CAShapeLayer] = []
    private var lit = [Bool](repeating: false, count: 72) // like the Face ID setup ring
    private var faceNode: SCNNode?

    private var front: String?
    private var sideA: String?
    private var sideB: String?
    private var chinUp: String?
    private var chinDown: String?
    private var sYaw: Float = 0, sPitch: Float = 0 // smoothed head pose, so the ring doesn't jitter
    private var hintAt = Date.distantPast
    private let green = UIColor(red: 0.29, green: 0.87, blue: 0.5, alpha: 1)

    // Oval safeguard: the scan only runs while the face sits inside the oval at the right distance.
    private let ovalDim = CAShapeLayer()
    private let ovalLine = CAShapeLayer()
    private var ovalCenter = CGPoint.zero
    private var ovalRX: CGFloat = 0, ovalRY: CGFloat = 0
    private var inS: CGFloat = 0
    private var inside = false
    private var lastFrame = Date()
    private var placeAt = Date.distantPast
    private var lastPlace = ""
    private var steady = 0
    private var startedAt: Date?
    private var doneAt: Date?
    private var finished = false
    private var distances: [Float] = []
    private var lights: [CGFloat] = []
    private var temps: [CGFloat] = []
    private let haptic = UIImpactFeedbackGenerator(style: .medium)

    // Head-turn guide: a small head icon showing the movement, and a pulsing arrow on the side to turn to.
    private enum Dir { case right, left, up, down }
    private let headIcon = UIImageView(image: UIImage(systemName: "face.smiling"))
    private let headBadge = UIView()
    private let arrow = UIImageView(image: UIImage(systemName: "arrow.right.circle.fill"))
    private var guide: Dir?
    private var firstSide: Int = 0 // 1 = side A was reached first (so A is "this way →"), 2 = side B

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        sceneView.frame = view.bounds
        sceneView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        sceneView.delegate = self
        sceneView.session.delegate = self
        sceneView.automaticallyUpdatesLighting = true
        view.addSubview(sceneView)

        let dim = UIView(frame: view.bounds)
        dim.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        dim.backgroundColor = UIColor.black.withAlphaComponent(0.25)
        dim.isUserInteractionEnabled = false
        view.addSubview(dim)

        label.textColor = .white
        label.font = .systemFont(ofSize: 22, weight: .semibold)
        label.textAlignment = .center
        label.numberOfLines = 2
        label.text = "Look straight at the screen"
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)

        percent.textColor = UIColor.white.withAlphaComponent(0.7)
        percent.font = .systemFont(ofSize: 15, weight: .regular)
        percent.textAlignment = .center
        percent.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(percent)

        let close = UIButton(type: .system)
        close.setTitle("✕", for: .normal)
        close.titleLabel?.font = .systemFont(ofSize: 22, weight: .semibold)
        close.tintColor = .white
        close.backgroundColor = UIColor.white.withAlphaComponent(0.15)
        close.layer.cornerRadius = 22
        close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(cancel), for: .touchUpInside)
        close.accessibilityLabel = "Close"
        view.addSubview(close)

        headBadge.backgroundColor = UIColor.black.withAlphaComponent(0.55)
        headBadge.layer.cornerRadius = 18
        headBadge.translatesAutoresizingMaskIntoConstraints = false
        headBadge.isUserInteractionEnabled = false
        view.addSubview(headBadge)
        headIcon.tintColor = .white
        headIcon.contentMode = .scaleAspectFit
        headIcon.translatesAutoresizingMaskIntoConstraints = false
        headBadge.addSubview(headIcon)

        arrow.tintColor = .white
        arrow.contentMode = .scaleAspectFit
        arrow.frame = CGRect(x: 0, y: 0, width: 60, height: 60)
        arrow.isHidden = true
        arrow.layer.shadowColor = UIColor.black.cgColor
        arrow.layer.shadowOpacity = 0.35
        arrow.layer.shadowRadius = 8
        view.addSubview(arrow)

        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            label.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            label.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -90),
            percent.topAnchor.constraint(equalTo: label.bottomAnchor, constant: 8),
            percent.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            close.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            close.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            close.widthAnchor.constraint(equalToConstant: 44),
            close.heightAnchor.constraint(equalToConstant: 44),
            headBadge.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            headBadge.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            headBadge.widthAnchor.constraint(equalToConstant: 72),
            headBadge.heightAnchor.constraint(equalToConstant: 72),
            headIcon.centerXAnchor.constraint(equalTo: headBadge.centerXAnchor),
            headIcon.centerYAnchor.constraint(equalTo: headBadge.centerYAnchor),
            headIcon.widthAnchor.constraint(equalToConstant: 46),
            headIcon.heightAnchor.constraint(equalToConstant: 46),
        ])
        animateHead(nil)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        guard ticks.isEmpty else { return }
        let c = CGPoint(x: view.bounds.midX, y: view.bounds.height * 0.42)
        ovalCenter = c
        ovalRX = view.bounds.width * 0.30
        ovalRY = ovalRX * 1.32
        let ovalRect = CGRect(x: c.x - ovalRX, y: c.y - ovalRY, width: ovalRX * 2, height: ovalRY * 2)
        let dim = UIBezierPath(rect: view.bounds)
        dim.append(UIBezierPath(ovalIn: ovalRect))
        ovalDim.path = dim.cgPath
        ovalDim.fillRule = .evenOdd
        ovalDim.fillColor = UIColor.black.withAlphaComponent(0.45).cgColor
        view.layer.insertSublayer(ovalDim, above: sceneView.layer)
        ovalLine.path = UIBezierPath(ovalIn: ovalRect).cgPath
        ovalLine.fillColor = UIColor.clear.cgColor
        ovalLine.lineWidth = 3
        ovalLine.lineDashPattern = [10, 8]
        ovalLine.strokeColor = UIColor.white.withAlphaComponent(0.6).cgColor
        view.layer.addSublayer(ovalLine)
        let r = view.bounds.width * 0.40
        for i in 0..<lit.count {
            let a = CGFloat(i) / CGFloat(lit.count) * .pi * 2
            let p1 = CGPoint(x: c.x + cos(a) * (r + 8), y: c.y + sin(a) * (r + 8))
            let p2 = CGPoint(x: c.x + cos(a) * (r + 30), y: c.y + sin(a) * (r + 30))
            let path = UIBezierPath()
            path.move(to: p1)
            path.addLine(to: p2)
            let t = CAShapeLayer()
            t.path = path.cgPath
            t.lineWidth = 3
            t.lineCap = .round
            t.strokeEnd = 0.45
            t.strokeColor = UIColor.white.withAlphaComponent(0.35).cgColor
            view.layer.addSublayer(t)
            ticks.append(t)
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        let config = ARFaceTrackingConfiguration()
        config.isLightEstimationEnabled = true
        sceneView.session.run(config, options: [.resetTracking, .removeExistingAnchors])
        haptic.prepare()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        sceneView.session.pause()
    }

    @objc private func cancel() {
        guard !finished else { return }
        finished = true
        onFinish?(nil)
    }

    // Live 3D face mesh from the TrueDepth camera.
    func renderer(_ renderer: SCNSceneRenderer, nodeFor anchor: ARAnchor) -> SCNNode? {
        guard anchor is ARFaceAnchor, let device = sceneView.device, let geo = ARSCNFaceGeometry(device: device) else { return nil }
        geo.firstMaterial?.fillMode = .lines
        geo.firstMaterial?.lightingModel = .constant
        geo.firstMaterial?.diffuse.contents = UIColor(red: 1, green: 0.68, blue: 0.82, alpha: 0.85)
        let node = SCNNode(geometry: geo)
        faceNode = node
        return node
    }

    func renderer(_ renderer: SCNSceneRenderer, didUpdate node: SCNNode, for anchor: ARAnchor) {
        guard let face = anchor as? ARFaceAnchor, let geo = node.geometry as? ARSCNFaceGeometry else { return }
        geo.update(from: face.geometry)
    }

    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        guard !finished else { return }
        if let done = doneAt {
            if Date().timeIntervalSince(done) > 1.0 { finish() }
            return
        }
        let dt = min(0.1, Date().timeIntervalSince(lastFrame)); lastFrame = Date()
        guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
            updateOval(place: "none", dt: dt)
            return
        }
        // Head pose and distance relative to the camera (the depth sensor gives real centimetres).
        let rel = simd_mul(simd_inverse(frame.camera.transform), face.transform)
        let fwd = rel.columns.2
        let yaw = atan2(fwd.x, fwd.z)
        let pitch = atan2(-fwd.y, fwd.z)
        let cm = -rel.columns.3.z * 100
        let light = frame.lightEstimate?.ambientIntensity ?? 1000
        let temp = frame.lightEstimate?.ambientColorTemperature ?? 6500

        // Where is the face on screen, and how far (the depth camera measures real centimetres)?
        let wp = face.transform.columns.3
        let sp = sceneView.projectPoint(SCNVector3(wp.x, wp.y, wp.z))
        let loose = front != nil // turning the head moves the face, so allow more room during the circle
        let tol: CGFloat = loose ? 0.55 : 0.36 // generous: roughly in the oval is enough
        let place: String
        if cm > (loose ? 60 : 55) { place = "far" }
        else if cm < (loose ? 17 : 19) { place = "near" }
        else if abs(CGFloat(sp.x) - ovalCenter.x) > ovalRX * tol || abs(CGFloat(sp.y) - ovalCenter.y) > ovalRY * tol { place = "off" }
        else { place = "ok" }
        updateOval(place: place, dt: dt)
        if !inside {
            if front == nil { steady = max(0, steady - 2) } else { startedAt = startedAt?.addingTimeInterval(dt) } // paused: the clock stops
            return
        }

        if front == nil {
            if light < 250 { label.text = "Too dark: face a window or a light"; steady = 0; return }
            if abs(yaw) > 0.2 || abs(pitch) > 0.2 { label.text = "Look straight at the screen"; steady = max(0, steady - 1); return }
            steady += 1
            label.text = "Hold still…"
            if steady > 8, let shot = photo() {
                front = shot
                startedAt = Date()
                haptic.impactOccurred()
                label.text = "Move your head slowly to complete the circle"
                hintAt = Date()
            }
            return
        }

        distances.append(cm)
        lights.append(light)
        temps.append(temp)
        sYaw += (yaw - sYaw) * 0.25
        sPitch += (pitch - sPitch) * 0.25
        let mag = hypot(sYaw, sPitch)
        if mag > 0.09 {
            let ang = (atan2(sPitch, -sYaw) + .pi * 2).truncatingRemainder(dividingBy: .pi * 2)
            let i = Int(((ang / (.pi * 2)) * Float(lit.count)).rounded()) % lit.count
            for k in -3...3 {
                let j = (i + k + lit.count) % lit.count
                if !lit[j] {
                    lit[j] = true
                    CATransaction.begin()
                    CATransaction.setAnimationDuration(0.35)
                    ticks[j].strokeEnd = 1
                    ticks[j].strokeColor = green.cgColor
                    CATransaction.commit()
                }
            }
        }
        // Five photos: front (taken), both sides, chin up and chin down.
        if sYaw > 0.28, sideA == nil, let shot = photo() { sideA = shot; haptic.impactOccurred(); if firstSide == 0 { firstSide = 1 } }
        if sYaw < -0.28, sideB == nil, let shot = photo() { sideB = shot; haptic.impactOccurred(); if firstSide == 0 { firstSide = 2 } }
        if sPitch > 0.17, abs(sYaw) < 0.25, chinUp == nil, let shot = photo() { chinUp = shot; haptic.impactOccurred() }
        if sPitch < -0.17, abs(sYaw) < 0.25, chinDown == nil, let shot = photo() { chinDown = shot; haptic.impactOccurred() }
        if Date().timeIntervalSince(hintAt) > 1.5 { updateGuide() }
        let n = lit.filter { $0 }.count
        percent.text = "\(n * 100 / lit.count)%"
        // Done at 80% of the ring with all four angle photos (or after 30 s with the photos taken so far).
        let enough = Double(n) / Double(lit.count) >= 0.8 && sideA != nil && sideB != nil && chinUp != nil && chinDown != nil
        if enough || Date().timeIntervalSince(startedAt ?? Date()) > 30 {
            doneAt = Date()
            CATransaction.begin()
            CATransaction.setAnimationDuration(0.4)
            ticks.forEach { $0.strokeEnd = 1; $0.strokeColor = green.cgColor }
            CATransaction.commit()
            percent.text = "100%"
            label.text = "Scan complete ✓"
            setGuide(nil)
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }

    /// Smoothly turns the oval green when the face is in place, pauses the scan (with hysteresis) when it isn't.
    private func updateOval(place: String, dt: TimeInterval) {
        inS += ((place == "ok" ? 1 : 0) - inS) * 0.18
        let was = inside
        if inside && inS < 0.25 { inside = false } else if !inside && inS > 0.6 { inside = true }
        let col = UIColor(red: 1 - inS * 0.71, green: 1 - inS * 0.13, blue: 1 - inS * 0.5, alpha: 0.6 + inS * 0.4)
        CATransaction.begin(); CATransaction.setDisableActions(true)
        ovalLine.strokeColor = col.cgColor
        CATransaction.commit()
        if was != inside {
            ovalLine.lineDashPattern = inside ? nil : [10, 8]
            if inside { lastPlace = ""; UIImpactFeedbackGenerator(style: .soft).impactOccurred(); if front == nil { label.text = "Hold still…" } else { hintAt = .distantPast } }
            else { setGuide(nil) }
        }
        if !inside && place != lastPlace && Date().timeIntervalSince(placeAt) > 0.7 {
            lastPlace = place; placeAt = Date()
            switch place {
            case "far": label.text = "Move a little closer"
            case "near": label.text = "Move the phone back a little"
            case "off": label.text = "Centre your face in the oval"
            default: label.text = front == nil ? "Place your face in the oval" : "Move back into the oval to continue"
            }
        }
    }

    /// Which way to turn next: one side, the other side, then whatever part of the ring is still empty.
    private func updateGuide() {
        var next: Dir
        if sideA == nil && sideB == nil {
            next = .right
        } else if sideA == nil || sideB == nil {
            next = .left // the first side reached was "this way →", so the other is ←
        } else {
            var best = -1.0, bestLen = 0
            for i in 0..<lit.count where !lit[i] {
                var len = 0
                while len < lit.count && !lit[(i + len) % lit.count] { len += 1 }
                if len > bestLen { bestLen = len; best = Double(i) + Double(len) / 2 }
            }
            let deg = (best < 0 ? 0 : best) / Double(lit.count) * 360
            next = (deg < 45 || deg >= 315) ? .right : deg < 135 ? .down : deg < 225 ? .left : .up
        }
        if next != guide { setGuide(next) }
    }

    private func setGuide(_ d: Dir?) {
        guide = d
        hintAt = Date()
        if let d = d {
            switch d {
            case .right: label.text = "Keep going slowly this way →"
            case .left: label.text = "Now slowly the other way ←"
            case .up: label.text = "Slowly lift your chin ↑"
            case .down: label.text = "Slowly lower your chin ↓"
            }
            let c = CGPoint(x: view.bounds.midX, y: view.bounds.height * 0.42)
            let rx = view.bounds.width * 0.40 + 46, ry = rx
            switch d {
            case .right: arrow.center = CGPoint(x: min(view.bounds.width - 36, c.x + rx), y: c.y); arrow.transform = .identity
            case .left: arrow.center = CGPoint(x: max(36, c.x - rx), y: c.y); arrow.transform = CGAffineTransform(rotationAngle: .pi)
            case .up: arrow.center = CGPoint(x: c.x, y: c.y - ry); arrow.transform = CGAffineTransform(rotationAngle: -.pi / 2)
            case .down: arrow.center = CGPoint(x: c.x, y: c.y + ry); arrow.transform = CGAffineTransform(rotationAngle: .pi / 2)
            }
            arrow.isHidden = false
            arrow.layer.removeAllAnimations()
            let pulse = CABasicAnimation(keyPath: "opacity")
            pulse.fromValue = 0.55
            pulse.toValue = 1.0
            pulse.duration = 0.5
            pulse.autoreverses = true
            pulse.repeatCount = .infinity
            arrow.layer.add(pulse, forKey: "pulse")
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        } else {
            arrow.isHidden = true
            arrow.layer.removeAllAnimations()
        }
        animateHead(d)
    }

    /// The little head turns the way the customer should turn (or swivels in a circle before the turning starts).
    private func animateHead(_ d: Dir?) {
        headIcon.layer.removeAllAnimations()
        headIcon.transform = .identity
        let anim = CAKeyframeAnimation(keyPath: "transform.translation")
        let s: CGFloat = 7
        if let d = d {
            let v: CGSize
            switch d {
            case .right: v = CGSize(width: s, height: 0)
            case .left: v = CGSize(width: -s, height: 0)
            case .up: v = CGSize(width: 0, height: -s)
            case .down: v = CGSize(width: 0, height: s)
            }
            anim.values = [CGSize.zero, v, v, CGSize.zero].map { NSValue(cgSize: $0) }
            anim.keyTimes = [0, 0.45, 0.8, 1]
            anim.duration = 1.4
        } else {
            anim.values = [CGSize(width: s, height: 0), CGSize(width: 0, height: s), CGSize(width: -s, height: 0), CGSize(width: 0, height: -s), CGSize(width: s, height: 0)].map { NSValue(cgSize: $0) }
            anim.duration = 2.4
        }
        anim.repeatCount = .infinity
        anim.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        headIcon.layer.add(anim, forKey: "swivel")
    }

    /// A clean photo of the face (mesh hidden), cropped to 3:4 portrait and sized for the AI.
    private func photo() -> String? {
        faceNode?.isHidden = true
        let img = sceneView.snapshot()
        faceNode?.isHidden = false
        let w = img.size.width, h = img.size.height
        let cw = min(w, h * 3 / 4), ch = cw * 4 / 3
        let crop = CGRect(x: (w - cw) / 2, y: max(0, (h - ch) / 2 - h * 0.05), width: cw, height: min(ch, h))
        // Pixels, not points: at most 960 px tall, so 5 photos stay well under the server's upload limit.
        let px = crop.height * img.scale
        let scale = min(1, 960 / px) * img.scale
        let size = CGSize(width: (crop.width * scale).rounded(), height: (crop.height * scale).rounded())
        let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
        let out = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in
            img.draw(in: CGRect(x: -crop.minX * scale, y: -crop.minY * scale, width: w * scale, height: h * scale))
        }
        guard let data = out.jpegData(compressionQuality: 0.8) else { return nil }
        return "data:image/jpeg;base64," + data.base64EncodedString()
    }

    private func finish() {
        guard !finished, let front = front else { return }
        finished = true
        let avg: ([Float]) -> Float = { $0.isEmpty ? 0 : $0.reduce(0, +) / Float($0.count) }
        let avgC: ([CGFloat]) -> CGFloat = { $0.isEmpty ? 0 : $0.reduce(0, +) / CGFloat($0.count) }
        // The finished 3D scan (face mesh visible) is kept as the result picture.
        let meshShot = sceneView.snapshot().jpegData(compressionQuality: 0.8)
        onFinish?([
            "mesh": meshShot as Any,
            "front": front,
            "sides": [sideA, sideB, chinUp, chinDown].compactMap { $0 },
            "depth": true,
            "distanceCm": Int(avg(distances).rounded()),
            "light": Int(avgC(lights).rounded()),
            "colorTemp": Int(avgC(temps).rounded()),
        ])
    }
}


/// SwiftUI wrapper: shows the scanner full screen and hands back the photos and depth readings.
struct FaceScanScreen: UIViewControllerRepresentable {
    let onFinish: ([String: Any]?) -> Void
    func makeUIViewController(context: Context) -> FaceScanViewController {
        let vc = FaceScanViewController()
        vc.onFinish = onFinish
        return vc
    }
    func updateUIViewController(_ uiViewController: FaceScanViewController, context: Context) {}
}

/// Phones without Face ID: one front-camera photo instead (no uploads from the photo library).
struct FrontCameraShot: UIViewControllerRepresentable {
    let onPhoto: (UIImage?) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(onPhoto) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = .camera
        p.cameraDevice = .front
        p.delegate = context.coordinator
        return p
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let onPhoto: (UIImage?) -> Void
        init(_ f: @escaping (UIImage?) -> Void) { onPhoto = f }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { onPhoto(info[.originalImage] as? UIImage) }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { onPhoto(nil) }
    }
}

func jpegDataURL(_ img: UIImage, maxHeight: CGFloat = 960) -> String? {
    let k = min(1, maxHeight / (img.size.height * img.scale)) * img.scale
    let size = CGSize(width: (img.size.width * k).rounded(), height: (img.size.height * k).rounded())
    let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
    let out = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    guard let d = out.jpegData(compressionQuality: 0.8) else { return nil }
    return "data:image/jpeg;base64," + d.base64EncodedString()
}
