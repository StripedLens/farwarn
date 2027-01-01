// client/lib/screens/map_data_screen.dart
// Settings > Map: storm and history defaults for this phone, the team's flight source and key, and where data comes from.

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../design_tokens.g.dart';
import '../models/unified_settings.dart';
import '../services/map_layers/flight_source.dart';
import '../services/map_layers/map_preferences.dart';
import '../services/settings_store.dart';
import '../theme.dart';
import '../widgets/stitch_settings_components.dart';

class MapDataTabContent extends StatefulWidget {
  final bool isAdmin;
  const MapDataTabContent({super.key, required this.isAdmin});

  @override
  State<MapDataTabContent> createState() => _MapDataTabContentState();
}

class _MapDataTabContentState extends State<MapDataTabContent> {
  static const Map<String, List<int>> _refreshChoices = {
    'adsblol': [30, 60],
    'flyitaly': [10, 15, 30, 60],
  };
  static const List<(String, String, String)> _credits = [
    (
      'Weather data, radar, storm data, tornado surveys and outlooks',
      'NOAA / National Weather Service',
      'https://www.weather.gov/'
    ),
    (
      'Past warnings, watches and tornado reports',
      'Iowa State University, Iowa Environmental Mesonet',
      'https://mesonet.agron.iastate.edu/'
    ),
    (
      'Flood zones',
      'FEMA National Flood Hazard Layer',
      'https://www.fema.gov/flood-maps/national-flood-hazard-layer'
    ),
    (
      'Street and dark maps',
      'OpenFreeMap © OpenMapTiles, data from OpenStreetMap',
      'https://openfreemap.org'
    ),
    (
      'Satellite and terrain maps',
      'U.S. Geological Survey',
      'https://www.usgs.gov/programs/national-geospatial-program/national-map'
    ),
    (
      'Flights (default)',
      'adsb.lol, Open Database License',
      'https://www.adsb.lol/'
    ),
    (
      'Flights (with a key)',
      'FlyItalyADSB, CC BY-SA 4.0',
      'https://flyitalyadsb.com'
    ),
  ];

  final TextEditingController _key = TextEditingController();
  bool _busy = false;
  bool _testing = false;
  String? _testText;
  FlightUsage? _usage;

  @override
  void initState() {
    super.initState();
    MapPreferences.load();
    if (widget.isAdmin) SettingsStore.instance.syncAll(isAdmin: true);
    _loadUsage();
  }

  @override
  void dispose() {
    _key.dispose();
    super.dispose();
  }

  Future<void> _loadUsage() async {
    if (!widget.isAdmin) return;
    final usage = await SettingsStore.instance.flightUsage();
    if (mounted) setState(() => _usage = usage);
  }

  Future<bool> _save(Map<String, dynamic> flights, [String? done]) async {
    setState(() => _busy = true);
    final ok =
        await SettingsStore.instance.saveAdminFeeds({'flights': flights});
    if (!mounted) return ok;
    setState(() {
      _busy = false;
      _testText = null;
    });
    if (!ok || done != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(ok ? done! : 'Could not save flight settings.')));
    }
    if (ok) await _loadUsage();
    return ok;
  }

  Future<void> _saveKey() async {
    final value = _key.text.trim();
    if (value.isEmpty) return;
    final ok = await _save({
      'apiKey': {'value': value}
    }, 'Key saved.');
    if (ok) _key.clear();
  }

  Future<void> _test() async {
    setState(() => _testing = true);
    final reply = await SettingsStore.instance.testFlights();
    if (!mounted) return;
    setState(() {
      _testing = false;
      _usage = FlightUsage.fromJson(reply['usage']) ?? _usage;
      _testText = reply['success'] == true
          ? 'Working.'
          : 'Not working: ${reply['message'] ?? 'no answer'}';
    });
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        key: const Key('settings_map_content'),
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _card('Tornado layers', [
              _about('Saved on this phone.'),
              _label('Storms to show'),
              ValueListenableBuilder<StormStrength>(
                valueListenable: MapPreferences.stormStrength,
                builder: (_, chosen, __) => _choices([
                  for (final s in StormStrength.values)
                    (
                      'settings_storms_${s.name}',
                      s.label,
                      s == chosen,
                      () => MapPreferences.setStormStrength(s)
                    ),
                ]),
              ),
              _label('History opens with'),
              ValueListenableBuilder<int>(
                valueListenable: MapPreferences.historyHours,
                builder: (_, chosen, __) => _choices([
                  for (final MapEntry(key: hours, value: text)
                      in historyRanges.entries)
                    (
                      'settings_history_$hours',
                      text,
                      hours == chosen,
                      () => MapPreferences.setHistoryHours(hours)
                    ),
                ]),
              ),
            ]),
            if (widget.isAdmin)
              ValueListenableBuilder<Map<String, dynamic>>(
                valueListenable: SettingsStore.instance.adminFeedsNotifier,
                builder: (_, feeds, __) => feeds['flights'] is Map
                    ? _flights(feeds['flights'] as Map)
                    : const SizedBox.shrink(),
              ),
            _card('Where map data comes from', [
              for (final (what, who, url) in _credits)
                InkWell(
                  onTap: () => launchUrl(Uri.parse(url),
                      mode: LaunchMode.externalApplication),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _about(what),
                        Text(who,
                            style: TextStyle(
                                fontSize: 13, color: context.palette.primary)),
                      ],
                    ),
                  ),
                ),
              const SizedBox(height: 6),
              _about('NOAA, the National Weather Service, FEMA and the other '
                  'sources don\'t endorse FarWarn. Flood zones are not for '
                  'insurance decisions.'),
            ]),
          ],
        ),
      );

  Widget _card(String title, List<Widget> children, {Widget? action}) {
    final palette = context.palette;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      color: palette.surfaceCardStitch,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
        side: BorderSide(color: palette.borderHairline),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(title,
                      style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: palette.textPrimary)),
                ),
                if (action != null) action,
              ],
            ),
            const SizedBox(height: 4),
            ...children,
          ],
        ),
      ),
    );
  }

  Widget _about(String text) => Text(text,
      style: TextStyle(
          fontSize: AppThemeTokens.fontSizeXs,
          color: context.palette.textSecondary));

  Widget _label(String text) => Padding(
        padding: const EdgeInsets.only(top: 12, bottom: 4),
        child: Text(text,
            style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: context.palette.textPrimary)),
      );

  Widget _choices(List<(String, String, bool, VoidCallback)> choices) => Wrap(
        spacing: 8,
        runSpacing: 4,
        children: [
          for (final (key, text, selected, onTap) in choices)
            ChoiceChip(
              key: Key(key),
              label: Text(text),
              selected: selected,
              onSelected: _busy ? null : (_) => onTap(),
            ),
        ],
      );

  Widget _flights(Map flights) {
    final palette = context.palette;
    final secret = SecretStatus.fromJson(flights['apiKey']);
    final flyItaly = flights['source'] == 'flyitaly';
    final choices = _refreshChoices[flyItaly ? 'flyitaly' : 'adsblol']!;
    final saved = flights['refreshSeconds'];
    final refresh =
        choices.contains(saved) ? saved as int : (flyItaly ? 15 : 30);
    return _card(
      'Flight source',
      [
        _about('Used by everyone on this server. Only one source is on at a '
            'time.'),
        RadioGroup<bool>(
          groupValue: flyItaly,
          onChanged: (value) {
            if (value == null || value == flyItaly || _busy) return;
            _save({
              'source': value ? 'flyitaly' : 'adsblol',
              'refreshSeconds': value ? 15 : 30,
            });
          },
          child: Column(
            children: [
              for (final (value, name, about) in const [
                (
                  false,
                  'adsb.lol',
                  'No key. 500 requests a day for each internet connection, '
                      'updated every 30 seconds or slower.'
                ),
                (
                  true,
                  'FlyItalyADSB',
                  'Needs your free key. 300,000 requests a month, updated as '
                      'often as every 10 seconds.'
                ),
              ])
                RadioListTile<bool>(
                  key:
                      Key('settings_flights_${value ? 'flyitaly' : 'adsblol'}'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  value: value,
                  title: Text(name,
                      style:
                          TextStyle(fontSize: 14, color: palette.textPrimary)),
                  subtitle: _about(about),
                ),
            ],
          ),
        ),
        if (flyItaly && !secret.configured)
          _about('Add a key below. Until then, flights keep coming from '
              'adsb.lol.'),
        _label('Refresh flights every'),
        _choices([
          for (final seconds in choices)
            (
              'settings_flight_refresh_$seconds',
              '$seconds seconds',
              seconds == refresh,
              () => _save({'refreshSeconds': seconds})
            ),
        ]),
        if (flyItaly) ...[
          const SizedBox(height: 6),
          _about('${monthlyEstimate(refresh)}. They are shared by everyone. '
              'The free plan also allows 30 requests a minute.'),
        ],
        if (_usage case final usage?) ...[
          const SizedBox(height: 6),
          Text(
            [
              if (!usage.monthly) 'The website:',
              usage.text(usage.monthly || refresh >= 30 ? refresh : 30),
              if (!usage.monthly)
                'Phones have their own requests. The map shows what\'s left '
                    'on this one.',
            ].join(' '),
            key: const Key('settings_flight_usage'),
            style: TextStyle(
                fontSize: AppThemeTokens.fontSizeXs,
                color: palette.textPrimary),
          ),
        ],
        if (_testText case final text?) ...[
          const SizedBox(height: 6),
          Semantics(
              liveRegion: true,
              child: Text(text,
                  key: const Key('settings_flight_test_result'),
                  style: TextStyle(fontSize: 13, color: palette.textPrimary))),
        ],
        const SizedBox(height: 14),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text('FlyItalyADSB key',
                style: TextStyle(fontSize: 13, color: palette.textPrimary)),
            StitchSecretBadge(status: secret),
          ],
        ),
        const SizedBox(height: 8),
        TextField(
          key: const Key('settings_flight_key'),
          controller: _key,
          obscureText: true,
          autocorrect: false,
          enableSuggestions: false,
          decoration: InputDecoration(
            labelText: secret.configured
                ? 'Paste a new key to replace it'
                : 'Paste your key',
            filled: true,
            fillColor: palette.canvas,
            border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg)),
            isDense: true,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            ElevatedButton(
              key: const Key('settings_flight_key_save'),
              onPressed: _busy ? null : _saveKey,
              child: Text(secret.configured ? 'Replace' : 'Save key'),
            ),
            if (secret.configured)
              TextButton(
                onPressed: _busy
                    ? null
                    : () => _save({
                          'apiKey': {'clear': true}
                        }, 'Key removed.'),
                child: const Text('Remove'),
              ),
          ],
        ),
        const SizedBox(height: 4),
        _about('The key stays on the server and is never shown again. Get one '
            'at flyitalyadsb.com.'),
      ],
      action: TextButton(
        key: const Key('settings_flight_test'),
        onPressed: _testing ? null : _test,
        child: Text(_testing ? 'Testing…' : 'Test'),
      ),
    );
  }
}
