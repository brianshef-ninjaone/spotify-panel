// Rounds the corners of a square cover image, the way Spotify draws its album art.
//
// Usage: osascript -l JavaScript round-cover.js <in-image> <out.png> <size-px> <radius-px>
//
// Uses AppKit, which ships with macOS, so nothing has to be installed. The output is a PNG
// with transparent corners.
ObjC.import('AppKit')

function run(argv) {
  const input = argv[0]
  const output = argv[1]
  const size = Number(argv[2])
  const radius = Number(argv[3])

  const source = $.NSImage.alloc.initWithContentsOfFile(input)
  if (!source.js && !source.isValid) return 'error: could not read ' + input

  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, size, size, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0,
  )

  $.NSGraphicsContext.saveGraphicsState
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep))

  const frame = $.NSMakeRect(0, 0, size, size)
  $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(frame, radius, radius).addClip
  source.drawInRectFromRectOperationFraction(frame, $.NSZeroRect, $.NSCompositingOperationSourceOver, 1.0)

  $.NSGraphicsContext.restoreGraphicsState

  const data = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary)
  data.writeToFileAtomically(output, true)

  return 'ok'
}
