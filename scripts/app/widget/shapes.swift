import SwiftUI

// The day shapes from web/src/home/DayShape.jsx, drawn 72 wide and scaled down evenly, so nothing is ever stretched.
struct DayShape: Shape {
    let day: Int
    func path(in r: CGRect) -> Path {
        let k = r.width / 72, H = max(72, r.height / k)
        let all = [arch, ticket, wavy, bubble, scallop, pill, clover]
        return svgPath(all[day](H)).applying(CGAffineTransform(scaleX: k, y: k).concatenating(CGAffineTransform(translationX: r.minX, y: r.minY)))
    }
}
struct Flower: Shape {
    func path(in r: CGRect) -> Path {
        svgPath("M71.3 30.7A29 29 0 0 1 128.7 30.7A29 29 0 0 1 169.3 71.3A29 29 0 0 1 169.3 128.7A29 29 0 0 1 128.7 169.3A29 29 0 0 1 71.3 169.3A29 29 0 0 1 30.7 128.7A29 29 0 0 1 30.7 71.3A29 29 0 0 1 71.3 30.7Z")
            .applying(CGAffineTransform(translationX: -6, y: -6).concatenating(CGAffineTransform(scaleX: r.width / 188, y: r.width / 188)))
    }
}
private func arch(_ H: Double) -> String { "M36 0a36 36 0 0 1 36 36V\(H - 10)a10 10 0 0 1 -10 10H10a10 10 0 0 1 -10 -10V36a36 36 0 0 1 36 -36Z" }
private func ticket(_ H: Double) -> String { let m = H / 2; return "M10 0H62a10 10 0 0 1 10 10V\(m - 6)a6 6 0 0 0 0 12V\(H - 10)a10 10 0 0 1 -10 10H10a10 10 0 0 1 -10 -10V\(m + 6)a6 6 0 0 0 0 -12V10a10 10 0 0 1 10 -10Z" }
private func bubble(_ H: Double) -> String { let b = H - 10; return "M12 0H60a12 12 0 0 1 12 12V\(b - 12)a12 12 0 0 1 -12 12H30L16 \(H)V\(b)H12a12 12 0 0 1 -12 -12V12a12 12 0 0 1 12 -12Z" }
private func pill(_ H: Double) -> String { "M36 0a36 36 0 0 1 36 36V\(H - 36)a36 36 0 0 1 -72 0V36a36 36 0 0 1 36 -36Z" }
private func wavy(_ H: Double) -> String {
    let A = 1.9, r = 36 - A, s = H - 72, half = Double.pi * r, len = 2 * half + 2 * s, k = (len / 13.4).rounded(), n = Int(k) * 10
    return "M" + (0..<n).map { i -> String in
        let q = len * Double(i) / Double(n), off = A * cos(2 * .pi * k * Double(i) / Double(n))
        var x, y, nx, ny: Double
        if q < half { let a = Double.pi + q / r; nx = cos(a); ny = sin(a); x = 36 + r * nx; y = 36 + r * ny }
        else if q < half + s { x = 36 + r; y = 36 + q - half; nx = 1; ny = 0 }
        else if q < 2 * half + s { let a = (q - half - s) / r; nx = cos(a); ny = sin(a); x = 36 + r * nx; y = H - 36 + r * ny }
        else { x = 36 - r; y = H - 36 - (q - 2 * half - s); nx = -1; ny = 0 }
        x += off * nx; y += off * ny
        return "\(x) \(y)"
    }.joined(separator: "L") + "Z"
}
private func scallop(_ H: Double) -> String {
    let p = 6.0, k = 5, a = (72 - 2 * p) / 5, m = Int(((H - 2 * p) / a).rounded()), b = (H - 2 * p) / Double(m)
    let sides: [(Double, Double, Int, Double)] = [(a, 0, k, a / 2), (0, b, m, b / 2), (-a, 0, k, a / 2), (0, -b, m, b / 2)]
    return "M\(p) \(p)" + sides.map { x, y, n, r in String(repeating: "a\(r) \(r) 0 0 1 \(x) \(y)", count: n) }.joined() + "Z"
}
private func clover(_ H: Double) -> String {
    let p = 7.0, m = max(2, Int(((H - 2 * p) / 30).rounded())), b = (H - 2 * p) / Double(m), r = b * 0.7
    func t(_ s: String, _ n: Int) -> String { String(repeating: s, count: n) }
    return "M\(p) \(p)" + t("a19.5 19.5 0 0 1 29 0", 2) + t("a\(r) \(r) 0 0 1 0 \(b)", m) + t("a19.5 19.5 0 0 1 -29 0", 2) + t("a\(r) \(r) 0 0 1 0 \(-b)", m) + "Z"
}

// the few path commands these shapes use: M L H V Z and round arcs (A, a)
func svgPath(_ s: String) -> Path {
    var p = Path(), at = CGPoint.zero, cmd: Character = " ", nums: [Double] = [], word = ""
    func num() { if let n = Double(word) { nums.append(n) }; word = "" }
    func run() {
        switch cmd {
        case "M": at = CGPoint(x: nums[0], y: nums[1]); p.move(to: at)
        case "L": at = CGPoint(x: nums[0], y: nums[1]); p.addLine(to: at)
        case "H": at.x = nums[0]; p.addLine(to: at)
        case "V": at.y = nums[0]; p.addLine(to: at)
        case "Z": p.closeSubpath()
        case "a", "A":
            let to = cmd == "a" ? CGPoint(x: at.x + nums[5], y: at.y + nums[6]) : CGPoint(x: nums[5], y: nums[6])
            let dx = to.x - at.x, dy = to.y - at.y, d = hypot(dx, dy), r = max(nums[0], d / 2), h = (r * r - d * d / 4).squareRoot()
            let side: Double = (nums[3] == nums[4]) ? 1 : -1
            let c = CGPoint(x: (at.x + to.x) / 2 + side * h * dy / d, y: (at.y + to.y) / 2 - side * h * dx / d)
            p.addArc(center: c, radius: r, startAngle: .radians(atan2(at.y - c.y, at.x - c.x)), endAngle: .radians(atan2(to.y - c.y, to.x - c.x)), clockwise: nums[4] == 0)
            at = to
        default: break
        }
        nums = []
    }
    for ch in s {
        if ch.isLetter, ch != "e" { num(); run(); cmd = ch } else if ch == " " { num() } else { word.append(ch) }
    }
    num(); run()
    return p
}
