import AppKit
let W = 1200, H = 900
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: W, pixelsHigh: H, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor(calibratedRed: 0.55, green: 0.6, blue: 0.65, alpha: 1).setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()
NSColor.white.setFill(); let plate = NSRect(x: 250, y: 380, width: 700, height: 160); NSBezierPath(roundedRect: plate, xRadius: 12, yRadius: 12).fill()
NSColor(calibratedRed: 0.1, green: 0.2, blue: 0.7, alpha: 1).setFill(); NSRect(x: 250, y: 380, width: 70, height: 160).fill()
let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 110), .foregroundColor: NSColor.black]
NSAttributedString(string: "34 QA 001", attributes: attrs).draw(at: NSPoint(x: 345, y: 395))
let a2: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 60), .foregroundColor: NSColor.white]
NSAttributedString(string: "KAPI NO 12", attributes: a2).draw(at: NSPoint(x: 400, y: 700))
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.9])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
