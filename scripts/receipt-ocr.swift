import Foundation
import AppKit
import Vision

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data(message.utf8))
    exit(1)
}
guard CommandLine.arguments.count == 2 else { fail("缺少图片路径") }
guard let image = NSImage(contentsOfFile: CommandLine.arguments[1]),
      let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { fail("图片无法读取，请使用清晰的 JPG、PNG 或 WebP") }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.usesLanguageCorrection = true
request.minimumTextHeight = 0.005
do {
    try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
    let observations = (request.results ?? []).sorted { a, b in
        if abs(a.boundingBox.midY - b.boundingBox.midY) < 0.012 { return a.boundingBox.minX < b.boundingBox.minX }
        return a.boundingBox.midY > b.boundingBox.midY
    }
    let lines = observations.compactMap { $0.topCandidates(1).first?.string }
    let data = try JSONSerialization.data(withJSONObject: ["text": lines.joined(separator: "\n"), "engine": "macOS Vision", "lineCount": lines.count])
    FileHandle.standardOutput.write(data)
} catch { fail("文字识别失败，请重新拍摄清晰、完整的小票") }
