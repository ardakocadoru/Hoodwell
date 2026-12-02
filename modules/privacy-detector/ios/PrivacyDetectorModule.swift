import ExpoModulesCore
import UIKit
import Vision

// On-device detection of faces and text lines with Apple's Vision framework.
// Nothing leaves the device: the image is read from a local file and only rectangles are returned.
// Boxes are normalised to 0...1 with the origin at the top-left of the upright image.
public class PrivacyDetectorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PrivacyDetector")

    AsyncFunction("detect") { (uri: String) -> [String: Any] in
      guard let url = Self.fileURL(from: uri),
            let data = try? Data(contentsOf: url),
            let image = UIImage(data: data),
            let cgImage = image.cgImage else {
        throw ImageUnreadableException()
      }

      let faces = VNDetectFaceRectanglesRequest()
      let text = VNRecognizeTextRequest()
      // Plates and phone numbers are not dictionary words; language correction would "fix" them.
      text.recognitionLevel = .accurate
      text.usesLanguageCorrection = false
      text.minimumTextHeight = 0.012
      #if targetEnvironment(simulator)
      // Simulator has no Neural Engine/GPU context for Vision; real devices keep the default.
      faces.usesCPUOnly = true
      text.usesCPUOnly = true
      #endif

      let handler = VNImageRequestHandler(cgImage: cgImage, orientation: Self.orientation(of: image), options: [:])
      do {
        try handler.perform([faces, text])
      } catch {
        throw DetectionFailedException(error.localizedDescription)
      }

      let faceBoxes = (faces.results ?? []).map { Self.box($0.boundingBox) }
      let lines: [[String: Any]] = (text.results ?? []).compactMap { observation in
        let candidates = observation.topCandidates(3).map(\.string)
        guard !candidates.isEmpty else { return nil }
        return ["text": candidates[0], "candidates": candidates, "box": Self.box(observation.boundingBox)]
      }

      return [
        "width": Double(image.size.width * image.scale),
        "height": Double(image.size.height * image.scale),
        "faces": faceBoxes,
        "texts": lines,
      ]
    }
  }

  private static func fileURL(from uri: String) -> URL? {
    if let url = URL(string: uri), url.scheme != nil { return url.isFileURL ? url : nil }
    return URL(fileURLWithPath: uri)
  }

  // Vision uses a bottom-left origin; the app works top-left.
  private static func box(_ r: CGRect) -> [String: Double] {
    ["x": Double(r.minX), "y": Double(1 - r.maxY), "width": Double(r.width), "height": Double(r.height)]
  }

  private static func orientation(of image: UIImage) -> CGImagePropertyOrientation {
    switch image.imageOrientation {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}

internal final class ImageUnreadableException: Exception, @unchecked Sendable {
  override var reason: String {
    "The image could not be read for privacy detection"
  }
}

internal final class DetectionFailedException: GenericException<String>, @unchecked Sendable {
  override var reason: String {
    "Privacy detection failed: \(param)"
  }
}
