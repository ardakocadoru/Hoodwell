package expo.modules.privacydetector

import android.graphics.BitmapFactory
import android.graphics.Rect
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// On-device detection of faces and text lines with Google ML Kit (bundled models, works offline).
// Nothing leaves the device: the image is read from a local file and only rectangles are returned.
// Boxes are normalised to 0..1 with the origin at the top-left of the image.
class PrivacyDetectorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PrivacyDetector")

    // Async functions run off the main thread, so blocking on the ML Kit tasks here is allowed.
    AsyncFunction("detect") { uri: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val bitmap = try {
        context.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it) }
      } catch (e: Exception) {
        null
      } ?: throw ImageUnreadableException()

      val width = bitmap.width.toDouble()
      val height = bitmap.height.toDouble()
      fun box(r: Rect) = mapOf(
        "x" to (r.left / width).coerceIn(0.0, 1.0),
        "y" to (r.top / height).coerceIn(0.0, 1.0),
        "width" to (r.width() / width).coerceIn(0.0, 1.0),
        "height" to (r.height() / height).coerceIn(0.0, 1.0),
      )

      val faceDetector = FaceDetection.getClient(
        FaceDetectorOptions.Builder()
          .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
          .setMinFaceSize(0.04f)
          .build()
      )
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      try {
        val image = InputImage.fromBitmap(bitmap, 0)
        val faces = Tasks.await(faceDetector.process(image))
        val text = Tasks.await(recognizer.process(image))
        mapOf(
          "width" to width,
          "height" to height,
          "faces" to faces.map { box(it.boundingBox) },
          "texts" to text.textBlocks.flatMap { block ->
            block.lines.mapNotNull { line ->
              val rect = line.boundingBox ?: return@mapNotNull null
              mapOf("text" to line.text, "candidates" to listOf(line.text), "box" to box(rect))
            }
          },
        )
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        throw DetectionFailedException(e.message ?: e.javaClass.simpleName)
      } finally {
        faceDetector.close()
        recognizer.close()
        bitmap.recycle()
      }
    }
  }
}

internal class ImageUnreadableException :
  CodedException("The image could not be read for privacy detection")

internal class DetectionFailedException(reason: String) :
  CodedException("Privacy detection failed: $reason")
