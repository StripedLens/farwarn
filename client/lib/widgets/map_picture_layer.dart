// client/lib/widgets/map_picture_layer.dart
// Draws one picture, such as radar or flood zones, at its place on the map. A new one replaces the old in a single frame,
// so nothing fades or blinks.

import 'package:flutter/widgets.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../services/map_layers/radar_source.dart';

class MapPictureLayer extends StatelessWidget {
  final ValueGetter<MapPicture?> picture;
  final Listenable? changes;
  final double opacity;

  const MapPictureLayer({
    super.key,
    required this.picture,
    required this.opacity,
    this.changes,
  });

  @override
  Widget build(BuildContext context) => MobileLayerTransformer(
        child: Builder(
          builder: (context) => CustomPaint(
            size: Size.infinite,
            painter: _PicturePainter(
                picture, MapCamera.of(context), opacity, changes),
          ),
        ),
      );
}

class _PicturePainter extends CustomPainter {
  final ValueGetter<MapPicture?> picture;
  final MapCamera camera;
  final double opacity;

  _PicturePainter(this.picture, this.camera, this.opacity, Listenable? changes)
      : super(repaint: changes);

  @override
  void paint(Canvas canvas, Size size) {
    final shown = picture();
    final image = shown?.image;
    if (shown == null || image == null || shown.blank) return;
    final box = shown.box;
    final place = Rect.fromPoints(
      camera.getOffsetFromOrigin(LatLng(box.north, box.west)),
      camera.getOffsetFromOrigin(LatLng(box.south, box.east)),
    );
    canvas.drawImageRect(
      image,
      Offset.zero & Size(image.width.toDouble(), image.height.toDouble()),
      place,
      Paint()
        ..filterQuality = FilterQuality.low
        ..color = Color.fromRGBO(0, 0, 0, opacity),
    );
  }

  @override
  bool shouldRepaint(_PicturePainter old) =>
      // The picture itself is announced through [changes]
      old.camera != camera || old.opacity != opacity || old.picture != picture;
}
