// client/lib/widgets/location_form_sheet.dart
// Modal bottom sheet for creating and editing monitored locations, plus delete confirmation flow.

import 'dart:math';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';

import '../models/facility.dart';
import '../models/group.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';
import '../services/database_service.dart';
import '../theme.dart';

import '../design_tokens.g.dart';

Future<bool> showLocationFormSheet({
  required BuildContext context,
  Facility? existingFacility,
}) async {
  final palette = MissionControlTheme.paletteOf(context);
  final result = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: palette.surfaceElevated,
    shape: RoundedRectangleBorder(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      side: BorderSide(color: palette.borderStrong),
    ),
    builder: (sheetContext) {
      return LocationFormSheet(existingFacility: existingFacility);
    },
  );
  return result == true;
}

Future<bool> confirmAndDeleteFacility(
  BuildContext context,
  Facility facility,
) async {
  final isAuthed = await ApiService.hasValidAuthCredentials();
  if (!context.mounted) return false;
  final palette = MissionControlTheme.paletteOf(context);
  if (!isAuthed) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: palette.urgencyExtreme,
        content: Text(
          'Sign in required before deleting locations.',
          style: TextStyle(color: palette.onAccent),
        ),
        action: SnackBarAction(
          label: 'Sign In',
          textColor: palette.onAccent,
          onPressed: () => AuthService.instance.signInWithGoogle(),
        ),
      ),
    );
    return false;
  }

  final confirmed = await showDialog<bool>(
    context: context,
    builder: (dialogContext) {
      final dialogPalette = MissionControlTheme.paletteOf(dialogContext);
      return AlertDialog(
        backgroundColor: dialogPalette.surfaceElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusXl),
          side: BorderSide(color: dialogPalette.borderStrong),
        ),
        title: Text(
          'Delete Location?',
          style: TextStyle(
              color: dialogPalette.textPrimary, fontWeight: FontWeight.bold),
        ),
        content: Text(
          'Remove "${facility.name}" from your monitored locations? This action cannot be undone.',
          style: TextStyle(color: dialogPalette.textSecondary, fontSize: 13),
        ),
        actions: [
          TextButton(
            key: const Key('cancel_delete_location_button'),
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            key: const Key('confirm_delete_location_button'),
            style: ElevatedButton.styleFrom(
              backgroundColor: dialogPalette.urgencyExtreme,
              foregroundColor: dialogPalette.onAccent,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Delete'),
          ),
        ],
      );
    },
  );

  if (confirmed != true || !context.mounted) return false;

  final writeResult = await ApiService.deleteFacility(facility.id);
  if (!context.mounted) return false;

  if (!writeResult.success) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: palette.urgencyExtreme,
        content: Text(
          writeResult.errorMessage ?? 'Failed to delete location.',
          style: TextStyle(color: palette.onAccent),
        ),
      ),
    );
    return false;
  }

  final synced = await ApiService.syncCatalog();
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: synced ? palette.safeGreen : palette.alertAmber,
        content: Text(
          synced
              ? 'Deleted "${facility.name}".'
              : 'Deleted "${facility.name}", but catalog refresh failed. Pull to sync.',
          style: TextStyle(color: palette.onAccent),
        ),
      ),
    );
  }
  return true;
}

class LocationFormSheet extends StatefulWidget {
  final Facility? existingFacility;

  const LocationFormSheet({
    super.key,
    this.existingFacility,
  });

  @override
  State<LocationFormSheet> createState() => _LocationFormSheetState();
}

class _LocationFormSheetState extends State<LocationFormSheet> {
  static const String _defaultGroupSentinel = '__default__';

  late final TextEditingController _nameController;
  late final TextEditingController _streetController;
  late final TextEditingController _cityController;
  late final TextEditingController _stateController;
  late final TextEditingController _zipController;
  late final TextEditingController _latController;
  late final TextEditingController _lonController;
  late final TextEditingController _codeController;

  List<FacilityGroup> _groups = const [];
  String _selectedGroupId = _defaultGroupSentinel;
  bool _loadingGroups = true;

  bool _isGeocoding = false;
  bool _isSaving = false;
  String? _matchedAddress;
  String? _geocodeError;
  String? _submitError;
  bool _submitErrorIsAuth = false;

  bool get _isEditing => widget.existingFacility != null;

  @override
  void initState() {
    super.initState();
    final f = widget.existingFacility;
    _nameController = TextEditingController(text: f?.name ?? '');
    _streetController = TextEditingController(text: f?.address ?? '');
    _cityController = TextEditingController(text: f?.city ?? '');
    _stateController = TextEditingController(
        text: (f?.state ?? '') == 'US' ? '' : (f?.state ?? ''));
    _zipController = TextEditingController(text: f?.zip ?? '');
    _latController =
        TextEditingController(text: f != null ? f.lat.toStringAsFixed(5) : '');
    _lonController =
        TextEditingController(text: f != null ? f.lon.toStringAsFixed(5) : '');
    _codeController = TextEditingController(text: f?.code ?? '');
    if (f != null && f.groupIds.isNotEmpty) {
      _selectedGroupId = f.groupIds.first;
    }
    _loadGroups();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _streetController.dispose();
    _cityController.dispose();
    _stateController.dispose();
    _zipController.dispose();
    _latController.dispose();
    _lonController.dispose();
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _loadGroups() async {
    List<FacilityGroup> loaded = const [];
    try {
      loaded = await DatabaseService.instance.getGroups();
    } catch (_) {}

    if (!mounted) return;
    setState(() {
      _groups = loaded;
      _loadingGroups = false;

      if (_selectedGroupId == _defaultGroupSentinel && loaded.isNotEmpty) {
        final defaultMatch = loaded
            .where((g) => g.name.toLowerCase() == 'my locations')
            .toList();
        _selectedGroupId =
            defaultMatch.isNotEmpty ? defaultMatch.first.id : loaded.first.id;
      } else if (_selectedGroupId != _defaultGroupSentinel &&
          !loaded.any((g) => g.id == _selectedGroupId)) {
        // Keep the existing facility's group ID selectable even if not present in cached groups.
        _groups = [
          FacilityGroup(
              id: _selectedGroupId, name: 'Current Group ($_selectedGroupId)'),
          ...loaded,
        ];
      }
    });
  }

  Future<void> _lookUpAddress() async {
    if (_isGeocoding || _isSaving) return;
    final street = _streetController.text.trim();
    final city = _cityController.text.trim();
    final state = _stateController.text.trim();
    final zip = _zipController.text.trim();

    if (street.isEmpty) {
      setState(() {
        _matchedAddress = null;
        _geocodeError =
            'Enter a street address before looking up coordinates, or enter latitude and longitude manually.';
      });
      return;
    }

    setState(() {
      _isGeocoding = true;
      _matchedAddress = null;
      _geocodeError = null;
      _submitError = null;
      _submitErrorIsAuth = false;
    });

    final result = await ApiService.geocodeAddress(
      address: street,
      city: city,
      state: state,
      zip: zip,
    );

    if (!mounted) return;
    setState(() {
      _isGeocoding = false;
      if (result.success && result.lat != null && result.lon != null) {
        _latController.text = result.lat!.toStringAsFixed(5);
        _lonController.text = result.lon!.toStringAsFixed(5);
        _matchedAddress = result.matchedAddress ??
            [street, city, state, zip].where((s) => s.isNotEmpty).join(', ');
        _geocodeError = null;
      } else {
        _matchedAddress = null;
        _geocodeError = result.errorMessage ??
            'No matching address found. Enter latitude and longitude manually.';
      }
    });
  }

  String _inferStateCode({
    required String explicitState,
    String? matchedAddress,
    ZoneResolutionResult? zone,
    String? existingState,
  }) {
    final trimmed = explicitState.trim().toUpperCase();
    if (trimmed.isNotEmpty) return trimmed;

    if (matchedAddress != null && matchedAddress.isNotEmpty) {
      final stateZipMatch =
          RegExp(r',\s*([A-Za-z]{2})\s+\d{5}').firstMatch(matchedAddress);
      if (stateZipMatch != null) {
        return stateZipMatch.group(1)!.toUpperCase();
      }
    }

    final ugc = zone?.zoneUgc ?? zone?.countyFips;
    if (ugc != null && ugc.length >= 2) {
      final prefix = ugc.substring(0, 2).toUpperCase();
      if (RegExp(r'^[A-Z]{2}$').hasMatch(prefix)) {
        return prefix;
      }
    }

    if (existingState != null && existingState.trim().isNotEmpty) {
      return existingState.trim().toUpperCase();
    }
    return 'US';
  }

  String _generateFacilityId() {
    final ts = DateTime.now().millisecondsSinceEpoch;
    final suffix = Random().nextInt(9000) + 1000;
    return 'loc-$ts-$suffix';
  }

  Future<void> _saveLocation() async {
    if (_isSaving || _isGeocoding) return;

    final name = _nameController.text.trim();
    final rawLat = _latController.text.trim();
    final rawLon = _lonController.text.trim();

    if (name.isEmpty) {
      setState(() {
        _submitError = 'Location name is required.';
        _submitErrorIsAuth = false;
      });
      return;
    }

    final lat = double.tryParse(rawLat);
    if (lat == null || lat < -90 || lat > 90) {
      setState(() {
        _submitError = 'Enter a valid latitude between -90 and 90.';
        _submitErrorIsAuth = false;
      });
      return;
    }

    final lon = double.tryParse(rawLon);
    if (lon == null || lon < -180 || lon > 180) {
      setState(() {
        _submitError = 'Enter a valid longitude between -180 and 180.';
        _submitErrorIsAuth = false;
      });
      return;
    }

    final isAuthed = await ApiService.hasValidAuthCredentials();
    if (!mounted) return;
    if (!isAuthed) {
      setState(() {
        _submitError = 'Sign in required before saving locations.';
        _submitErrorIsAuth = true;
      });
      return;
    }

    setState(() {
      _isSaving = true;
      _submitError = null;
      _submitErrorIsAuth = false;
    });

    final existing = widget.existingFacility;
    final coordsChanged = existing == null ||
        (existing.lat - lat).abs() > 0.0001 ||
        (existing.lon - lon).abs() > 0.0001;
    final missingZoneData = existing == null ||
        (existing.wfo == null || existing.wfo!.trim().isEmpty) ||
        (existing.zoneUgc == null || existing.zoneUgc!.trim().isEmpty) ||
        (existing.countyFips == null || existing.countyFips!.trim().isEmpty);

    ZoneResolutionResult? resolvedZone;
    if (coordsChanged || missingZoneData) {
      resolvedZone = await ApiService.resolveZones(lat: lat, lon: lon);
    }

    final stateCode = _inferStateCode(
      explicitState: _stateController.text,
      matchedAddress: _matchedAddress,
      zone: resolvedZone,
      existingState: existing?.state,
    );

    final code = _codeController.text.trim();
    final groupId =
        _selectedGroupId == _defaultGroupSentinel ? null : _selectedGroupId;

    final payload = <String, dynamic>{
      'id': existing?.id ?? _generateFacilityId(),
      'name': name,
      if (code.isNotEmpty) 'code': code,
      'address': _streetController.text.trim(),
      'city': _cityController.text.trim(),
      'state': stateCode,
      'zip': _zipController.text.trim(),
      'lat': lat,
      'lon': lon,
      if (groupId != null && groupId.isNotEmpty) 'groupId': groupId,
      if (resolvedZone?.county != null)
        'county': resolvedZone!.county
      else if (!coordsChanged && existing.county != null)
        'county': existing.county,
      if (resolvedZone?.countyFips != null)
        'countyFips': resolvedZone!.countyFips
      else if (!coordsChanged && existing.countyFips != null)
        'countyFips': existing.countyFips,
      if (resolvedZone?.wfo != null)
        'wfo': resolvedZone!.wfo
      else if (!coordsChanged && existing.wfo != null)
        'wfo': existing.wfo,
      if (resolvedZone?.zoneUgc != null)
        'zoneUgc': resolvedZone!.zoneUgc
      else if (!coordsChanged && existing.zoneUgc != null)
        'zoneUgc': existing.zoneUgc,
      if (resolvedZone?.fireZone != null)
        'fireZone': resolvedZone!.fireZone
      else if (!coordsChanged && existing.fireZone != null)
        'fireZone': existing.fireZone,
      if (resolvedZone?.radarStation != null)
        'radarStation': resolvedZone!.radarStation
      else if (!coordsChanged && existing.radarStation != null)
        'radarStation': existing.radarStation,
    };

    final writeResult = await ApiService.upsertFacility(payload);
    if (!mounted) return;

    if (!writeResult.success) {
      setState(() {
        _isSaving = false;
        _submitError = writeResult.errorMessage ??
            'Unable to save location. Please try again.';
        _submitErrorIsAuth = writeResult.isAuthError;
      });
      return;
    }

    await ApiService.syncCatalog();
    if (!mounted) return;
    Navigator.of(context).pop(true);
  }

  InputDecoration _inputDecoration(
    MissionControlPalette palette, {
    String? hintText,
  }) {
    return InputDecoration(
      hintText: hintText,
      hintStyle: TextStyle(color: palette.textDim, fontSize: 13),
      filled: true,
      fillColor: palette.surface,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        borderSide: BorderSide(color: palette.borderStrong),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        borderSide: BorderSide(color: palette.borderStrong),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
        borderSide: BorderSide(color: palette.primary, width: 1.5),
      ),
    );
  }

  Widget _fieldLabel(
    MissionControlPalette palette,
    String text, {
    bool section = false,
  }) {
    return Padding(
      padding: EdgeInsets.only(bottom: section ? 8 : 6),
      child: Text(
        text,
        style: TextStyle(
          fontSize: section ? 12 : 11,
          fontWeight: section ? FontWeight.w600 : FontWeight.w500,
          color: palette.textSecondary,
          letterSpacing: 0.2,
        ),
      ),
    );
  }

  Widget _buildGeocodeStatusCard({
    required MissionControlPalette palette,
    required Key key,
    required Color accentColor,
    required IconData icon,
    required String message,
  }) {
    return ClipRRect(
      key: key,
      borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
      child: Container(
        width: double.infinity,
        decoration: BoxDecoration(
          color: palette.surface,
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
          border: Border.all(color: palette.borderStrong),
        ),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(width: 3, color: accentColor),
              Expanded(
                child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(icon, color: accentColor, size: 18),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          message,
                          style: TextStyle(
                            color: palette.textPrimary,
                            fontSize: 12,
                            height: 1.35,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final palette = MissionControlTheme.paletteOf(context);
    final mediaQuery = MediaQuery.of(context);
    final maxHeight = mediaQuery.size.height * 0.85;
    final bottomInset = mediaQuery.viewInsets.bottom;

    return SafeArea(
      top: false,
      child: Padding(
        padding: EdgeInsets.only(bottom: bottomInset),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: maxHeight),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Drag handle
              Padding(
                padding: const EdgeInsets.only(top: 10, bottom: 4),
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: palette.borderStrong,
                    borderRadius:
                        BorderRadius.circular(AppThemeTokens.radiusXs),
                  ),
                ),
              ),
              // Sheet header
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 8, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        _isEditing ? 'Edit Location' : 'Add Location',
                        style: TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.bold,
                          color: palette.textPrimary,
                        ),
                      ),
                    ),
                    IconButton(
                      key: const Key('location_sheet_close_button'),
                      tooltip: 'Close',
                      icon: Icon(Icons.close, color: palette.textSecondary),
                      onPressed: _isSaving
                          ? null
                          : () => Navigator.of(context).pop(false),
                    ),
                  ],
                ),
              ),
              // Scrollable form body
              Flexible(
                child: SingleChildScrollView(
                  key: const Key('location_form_scroll'),
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // 1. Location Name
                      _fieldLabel(palette, 'Location Name', section: true),
                      TextField(
                        key: const Key('location_name_field'),
                        controller: _nameController,
                        textInputAction: TextInputAction.next,
                        style:
                            TextStyle(color: palette.textPrimary, fontSize: 14),
                        decoration: _inputDecoration(
                          palette,
                          hintText: 'e.g. Charleston Warehouse',
                        ),
                      ),
                      const SizedBox(height: 16),

                      // 2. Address Lookup Section
                      _fieldLabel(palette, 'Address Lookup', section: true),
                      _fieldLabel(palette, 'Street Address'),
                      TextField(
                        key: const Key('location_street_field'),
                        controller: _streetController,
                        textInputAction: TextInputAction.next,
                        style:
                            TextStyle(color: palette.textPrimary, fontSize: 14),
                        decoration: _inputDecoration(
                          palette,
                          hintText: '1200 Harbor View Rd',
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            flex: 6,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _fieldLabel(palette, 'City'),
                                TextField(
                                  key: const Key('location_city_field'),
                                  controller: _cityController,
                                  textInputAction: TextInputAction.next,
                                  style: TextStyle(
                                      color: palette.textPrimary, fontSize: 14),
                                  decoration: _inputDecoration(
                                    palette,
                                    hintText: 'Charleston',
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            flex: 3,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _fieldLabel(palette, 'State'),
                                TextField(
                                  key: const Key('location_state_field'),
                                  controller: _stateController,
                                  textCapitalization:
                                      TextCapitalization.characters,
                                  textInputAction: TextInputAction.next,
                                  style: TextStyle(
                                      color: palette.textPrimary, fontSize: 14),
                                  decoration: _inputDecoration(
                                    palette,
                                    hintText: 'SC',
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            flex: 3,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _fieldLabel(palette, 'ZIP'),
                                TextField(
                                  key: const Key('location_zip_field'),
                                  controller: _zipController,
                                  keyboardType: TextInputType.number,
                                  textInputAction: TextInputAction.done,
                                  style: TextStyle(
                                      color: palette.textPrimary, fontSize: 14),
                                  decoration: _inputDecoration(
                                    palette,
                                    hintText: '29412',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        width: double.infinity,
                        child: OutlinedButton.icon(
                          key: const Key('location_lookup_button'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: palette.primary,
                            side: BorderSide(color: palette.primary),
                            padding: const EdgeInsets.symmetric(vertical: 11),
                            shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(
                                    AppThemeTokens.radiusLg)),
                          ),
                          icon: _isGeocoding
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2),
                                )
                              : const Icon(Icons.search, size: 18),
                          label: Text(_isGeocoding
                              ? 'Looking Up Address...'
                              : 'Look Up Address'),
                          onPressed: (_isGeocoding || _isSaving)
                              ? null
                              : _lookUpAddress,
                        ),
                      ),

                      // 3. Matched Confirmation or Geocode Error Card
                      if (_matchedAddress != null) ...[
                        const SizedBox(height: 12),
                        _buildGeocodeStatusCard(
                          palette: palette,
                          key: const Key('location_geocode_match_card'),
                          accentColor: palette.safeGreen,
                          icon: Icons.check_circle,
                          message: 'Matched: $_matchedAddress',
                        ),
                      ],
                      if (_geocodeError != null) ...[
                        const SizedBox(height: 12),
                        _buildGeocodeStatusCard(
                          palette: palette,
                          key: const Key('location_geocode_error_card'),
                          accentColor: palette.urgencyExtreme,
                          icon: Icons.error_outline,
                          message: _geocodeError!,
                        ),
                      ],
                      const SizedBox(height: 16),

                      // 4. Coordinates (Manual Fallback)
                      _fieldLabel(palette, 'Coordinates (Manual Fallback)',
                          section: true),
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _fieldLabel(palette, 'Latitude'),
                                TextField(
                                  key: const Key('location_lat_field'),
                                  controller: _latController,
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                    signed: true,
                                    decimal: true,
                                  ),
                                  textInputAction: TextInputAction.next,
                                  style: TextStyle(
                                      color: palette.textPrimary, fontSize: 14),
                                  decoration: _inputDecoration(
                                    palette,
                                    hintText: '32.7357',
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _fieldLabel(palette, 'Longitude'),
                                TextField(
                                  key: const Key('location_lon_field'),
                                  controller: _lonController,
                                  keyboardType:
                                      const TextInputType.numberWithOptions(
                                    signed: true,
                                    decimal: true,
                                  ),
                                  textInputAction: TextInputAction.next,
                                  style: TextStyle(
                                      color: palette.textPrimary, fontSize: 14),
                                  decoration: _inputDecoration(
                                    palette,
                                    hintText: '-79.9311',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // 5. Optional Location Code
                      _fieldLabel(palette, 'Location Code (Optional)',
                          section: true),
                      TextField(
                        key: const Key('location_code_field'),
                        controller: _codeController,
                        textInputAction: TextInputAction.done,
                        style:
                            TextStyle(color: palette.textPrimary, fontSize: 14),
                        decoration: _inputDecoration(
                          palette,
                          hintText: 'e.g. CHS-01',
                        ),
                      ),
                      const SizedBox(height: 16),

                      // 6. Group Dropdown
                      _fieldLabel(palette, 'Group', section: true),
                      if (_loadingGroups)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 8),
                          child: LinearProgressIndicator(minHeight: 2),
                        )
                      else
                        DropdownButtonFormField<String>(
                          key: const Key('location_group_dropdown'),
                          initialValue: _groups.isEmpty
                              ? _defaultGroupSentinel
                              : (_groups.any((g) => g.id == _selectedGroupId)
                                  ? _selectedGroupId
                                  : _defaultGroupSentinel),
                          dropdownColor: palette.surface,
                          style: TextStyle(
                              color: palette.textPrimary, fontSize: 14),
                          decoration: _inputDecoration(palette),
                          items: [
                            if (_groups.isEmpty)
                              const DropdownMenuItem<String>(
                                value: _defaultGroupSentinel,
                                child: Text('My Locations (Default)'),
                              ),
                            ..._groups.map(
                              (g) => DropdownMenuItem<String>(
                                value: g.id,
                                child: Text(
                                  g.name,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ),
                          ],
                          onChanged: _isSaving
                              ? null
                              : (val) {
                                  if (val != null) {
                                    setState(() => _selectedGroupId = val);
                                  }
                                },
                        ),

                      // Inline submit / validation / auth / HTTP 403 error banner
                      if (_submitError != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          key: const Key('location_submit_error_banner'),
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color:
                                palette.urgencyExtreme.withValues(alpha: 0.14),
                            borderRadius:
                                BorderRadius.circular(AppThemeTokens.radiusLg),
                            border: Border.all(color: palette.urgencyExtreme),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(
                                    Icons.warning_amber_rounded,
                                    color: palette.urgencyExtreme,
                                    size: 18,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _submitError!,
                                      style: TextStyle(
                                        color: palette.textPrimary,
                                        fontSize: 12,
                                        height: 1.35,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              if (_submitErrorIsAuth) ...[
                                const SizedBox(height: 8),
                                OutlinedButton.icon(
                                  key: const Key(
                                      'location_signin_prompt_button'),
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: palette.textPrimary,
                                    side: BorderSide(color: palette.textLight),
                                    visualDensity: VisualDensity.compact,
                                  ),
                                  icon: const Icon(Icons.login, size: 16),
                                  label: const Text('Sign In with Google'),
                                  onPressed: () =>
                                      AuthService.instance.signInWithGoogle(),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              // 7. Sticky Bottom Action Row
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                decoration: BoxDecoration(
                  color: palette.surfaceElevated,
                  border: Border(top: BorderSide(color: palette.borderStrong)),
                ),
                child: SizedBox(
                  width: double.infinity,
                  height: 46,
                  child: ElevatedButton(
                    key: const Key('location_save_button'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: palette.primary,
                      foregroundColor: palette.onAccent,
                      shape: RoundedRectangleBorder(
                          borderRadius:
                              BorderRadius.circular(AppThemeTokens.radiusLg)),
                    ),
                    onPressed:
                        (_isSaving || _isGeocoding) ? null : _saveLocation,
                    child: _isSaving
                        ? SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                                strokeWidth: 2, color: palette.onAccent),
                          )
                        : Text(
                            _isEditing ? 'Save Changes' : 'Save Location',
                            style: const TextStyle(
                                fontSize: 14, fontWeight: FontWeight.w600),
                          ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
