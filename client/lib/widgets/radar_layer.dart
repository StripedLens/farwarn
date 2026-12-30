// client/lib/widgets/radar_layer.dart
// The radar pictures on the map. While playing, the other pictures are loaded unseen, so they change without flicker.

import 'package:material_ui/material_ui.dart';
import 'package:flutter_map/flutter_map.dart';

import '../services/map_layers/map_layer_http.dart';
import '../services/map_layers/map_layer_sources.dart';
import '../services/map_layers/radar_player.dart';

class RadarLayer extends StatelessWidget {
  /// The still picture to show when nothing can be played, such as the backup.
  final RadarFrame frame;
  final bool backup;
  final RadarPlayer player;
  final double opacity;
  final TileProvider tileProvider;

  /// A tile of the newest picture didn't load.
  final void Function(RadarFrame frame) onError;

  const RadarLayer({
    super.key,
    required this.frame,
    required this.backup,
    required this.player,
    required this.opacity,
    required this.tileProvider,
    required this.onError,
  });

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: player,
        builder: (context, _) {
          final canPlay = !backup && player.canPlay;
          final shown = canPlay ? player.shown! : frame;
          return Stack(
            key: Key('map_radar_${backup ? 'backup' : 'main'}'),
            fit: StackFit.expand,
            children: [
              for (final f
                  in canPlay && player.playing ? player.frames : [shown])
                Opacity(
                  key: ValueKey(f.tiles),
                  opacity: f.tiles == shown.tiles ? opacity : 0,
                  child: _tiles(f),
                ),
            ],
          );
        },
      );

  Widget _tiles(RadarFrame f) => TileLayer(
        urlTemplate: f.tiles,
        userAgentPackageName: mapUserAgent,
        // Each picture covers four usual ones, which needs far fewer requests
        tileDimension: backup ? 256 : 512,
        zoomOffset: backup ? 0 : -1,
        maxNativeZoom: 8,
        panBuffer: 0,
        tileProvider: tileProvider,
        tileBuilder: backup
            ? null
            : (_, child, tile) => _CountedTile(
                  player: player,
                  picture: f.tiles,
                  loaded: tile.loadFinishedAt != null,
                  child: child,
                ),
        errorTileCallback: (_, __, ___) => onError(f),
      );
}

/// Tells the player which tiles are still loading.
class _CountedTile extends StatefulWidget {
  final RadarPlayer player;
  final String picture;
  final bool loaded;
  final Widget child;
  const _CountedTile({
    required this.player,
    required this.picture,
    required this.loaded,
    required this.child,
  });

  @override
  State<_CountedTile> createState() => _CountedTileState();
}

class _CountedTileState extends State<_CountedTile> {
  @override
  void initState() {
    super.initState();
    _count(widget, 1);
  }

  void _count(_CountedTile w, int by) =>
      w.player.countTiles(w.picture, tiles: by, loading: w.loaded ? 0 : by);

  @override
  void didUpdateWidget(_CountedTile old) {
    super.didUpdateWidget(old);
    _count(old, -1);
    _count(widget, 1);
  }

  @override
  void dispose() {
    _count(widget, -1);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
