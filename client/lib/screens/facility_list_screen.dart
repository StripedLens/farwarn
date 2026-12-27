// client/lib/screens/facility_list_screen.dart
// Facility roster with status indicators, filtering, and search.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../models/facility.dart';
import '../models/alert.dart';
import '../design_tokens.g.dart';
import '../theme.dart';
import '../services/alert_store.dart';
import '../services/facility_store.dart';
import '../services/api_service.dart';
import '../widgets/sync_status_banner.dart';
import '../services/auth_service.dart';
import '../services/alert_profile_service.dart';
import '../services/push_service.dart';
import '../utils/triage_helpers.dart';
import '../widgets/facility_detail_sheet.dart';
import '../widgets/location_form_sheet.dart';

class FacilityListScreen extends StatefulWidget {
  final VoidCallback? onOpenSettings;
  final AlertStore? alertStore;
  final FacilityStore? facilityStore;
  final bool isActive;
  final void Function(Facility facility)? onViewFacilityOnMap;
  final void Function(HazardAlert alert, List<Facility> facilities)?
      onViewAlertOnMap;

  const FacilityListScreen({
    super.key,
    this.onOpenSettings,
    this.alertStore,
    this.facilityStore,
    this.isActive = true,
    this.onViewFacilityOnMap,
    this.onViewAlertOnMap,
  });

  @override
  State<FacilityListScreen> createState() => _FacilityListScreenState();
}

class _FacilityListScreenState extends State<FacilityListScreen> {
  late final AlertStore _alertStore;
  late final bool _ownsAlertStore;
  late final FacilityStore _facilityStore;
  late final bool _ownsFacilityStore;
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = "";
  bool _threatenedOnly = false;
  bool _isSyncing = false;
  bool _hasToken = false;
  bool _hasPendingAlertUpdate = false;

  // Memoized derived alert & facility search/sort index
  int _cachedAlertRevision = -1;
  List<Facility>? _cachedFacilitiesRef;
  Map<String, List<HazardAlert>> _cachedAlertsByFacility = const {};
  List<FacilitySearchEntry> _sortedSearchIndex = const [];
  List<FacilitySearchEntry> _threatenedSearchIndex = const [];
  int _threatenedCount = 0;

  @visibleForTesting
  int debugAlertIndexBuildCount = 0;

  @visibleForTesting
  int debugFacilitySortCount = 0;

  AlertFetchResult? get _fetchResult => _alertStore.fetchResult;
  List<HazardAlert> get _alerts => _alertStore.activeAlerts;
  List<Facility> get _facilities => _facilityStore.facilities;
  bool get _facilitiesLoaded => _facilityStore.isLoaded;
  bool get _isLoading => !_facilitiesLoaded || _alertStore.isLoading;
  bool get _isFullyHealthy =>
      !_isLoading && (_fetchResult?.isAllFeedsHealthy ?? false);

  @override
  void initState() {
    super.initState();
    _ownsAlertStore = widget.alertStore == null;
    _alertStore = widget.alertStore ?? AlertStore();
    _alertStore.addListener(_onAlertStoreChanged);
    _ownsFacilityStore = widget.facilityStore == null;
    _facilityStore = widget.facilityStore ?? FacilityStore();
    _facilityStore.addListener(_onFacilityStoreChanged);
    ApiService.catalogRevision.addListener(_onCatalogUpdated);
    AuthService.instance.userNotifier.addListener(_onAuthChanged);
    _loadAuthToken();
    if (_ownsFacilityStore) {
      _facilityStore.refresh();
    }
    if (_ownsAlertStore) {
      _alertStore.refresh();
    }
  }

  @override
  void didUpdateWidget(covariant FacilityListScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!oldWidget.isActive && widget.isActive && _hasPendingAlertUpdate) {
      _hasPendingAlertUpdate = false;
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    _alertStore.removeListener(_onAlertStoreChanged);
    if (_ownsAlertStore) {
      _alertStore.dispose();
    }
    _facilityStore.removeListener(_onFacilityStoreChanged);
    if (_ownsFacilityStore) {
      _facilityStore.dispose();
    }
    ApiService.catalogRevision.removeListener(_onCatalogUpdated);
    AuthService.instance.userNotifier.removeListener(_onAuthChanged);
    super.dispose();
  }

  void _onAlertStoreChanged() {
    if (!mounted) return;
    if (!widget.isActive) {
      _hasPendingAlertUpdate = true;
      return;
    }
    setState(() {});
  }

  void _ensureDerivedIndex() {
    final currentRevision = _alertStore.dataRevision;
    final alertRevisionChanged = currentRevision != _cachedAlertRevision;
    final facilitiesChanged = !identical(_facilities, _cachedFacilitiesRef);

    if (alertRevisionChanged) {
      _cachedAlertsByFacility = indexAlertsByFacility(_alerts);
      _cachedAlertRevision = currentRevision;
      debugAlertIndexBuildCount++;
    }

    if (alertRevisionChanged || facilitiesChanged) {
      _sortedSearchIndex = buildSortedFacilitySearchIndex(
        _facilities,
        _cachedAlertsByFacility,
      );
      int count = 0;
      while (count < _sortedSearchIndex.length &&
          _sortedSearchIndex[count].isThreatened) {
        count++;
      }
      _threatenedCount = count;
      _threatenedSearchIndex =
          count == 0 ? const [] : _sortedSearchIndex.sublist(0, count);
      _cachedFacilitiesRef = _facilities;
      debugFacilitySortCount++;
    }
  }

  void _onFacilityStoreChanged() {
    if (!mounted) return;
    if (!widget.isActive) {
      _hasPendingAlertUpdate = true;
      return;
    }
    setState(() {});
  }

  void _onCatalogUpdated() {
    if (!mounted) return;
    _loadAuthToken();
    if (_ownsAlertStore) {
      _alertStore.refresh();
    }
  }

  void _onAuthChanged() {
    if (mounted) _loadAuthToken();
  }

  Future<void> _loadAuthToken() async {
    String token = '';
    try {
      token = await ApiService.getAuthToken();
    } catch (_) {}

    if (mounted) {
      setState(() {
        _hasToken = token.isNotEmpty;
      });
    }
  }

  Future<void> _loadData() async {
    await Future.wait([
      _facilityStore.refresh(),
      _loadAuthToken(),
      _alertStore.refresh(),
    ]);
  }

  void _clearSearch() {
    _searchController.clear();
    setState(() => _searchQuery = '');
  }

  void _showAllFacilities() {
    _searchController.clear();
    setState(() {
      _threatenedOnly = false;
      _searchQuery = '';
    });
  }

  Future<void> _syncCatalogNow() async {
    if (_isSyncing) return;
    setState(() => _isSyncing = true);

    final synced = await ApiService.syncCatalog();
    if (synced) {
      try {
        await AlertProfileService.instance.syncFromServer();
        await PushService.instance.registerCurrentToken();
      } catch (_) {}
    }

    if (mounted) {
      setState(() => _isSyncing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: synced
              ? MissionControlTheme.safeGreen
              : MissionControlTheme.alertRed,
          content: Text(
            synced
                ? 'Facility catalog synced successfully.'
                : 'Catalog sync failed. Check your server connection or sign in again.',
            style: const TextStyle(color: AppThemeTokens.textWhite),
          ),
        ),
      );
    }
  }

  bool get _isAuthenticated =>
      AuthService.instance.currentUser != null || _hasToken;

  Future<void> _openLocationForm({Facility? existingFacility}) async {
    final saved = await showLocationFormSheet(
      context: context,
      existingFacility: existingFacility,
    );
    if (saved && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: MissionControlTheme.safeGreen,
          content: Text(
            existingFacility != null
                ? 'Location updated successfully.'
                : 'Location added successfully.',
            style: const TextStyle(color: AppThemeTokens.textWhite),
          ),
        ),
      );
      await _loadData();
    }
  }

  Future<void> _deleteFacility(Facility facility) async {
    final deleted = await confirmAndDeleteFacility(context, facility);
    if (deleted && mounted) {
      await _loadData();
    }
  }

  Widget _buildEmptyFacilitiesState() {
    final isAuthenticated = _isAuthenticated;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 28),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.business_outlined,
              size: 48,
              color: MissionControlTheme.textDim,
            ),
            const SizedBox(height: 14),
            const Text(
              'No Facilities Cached',
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.bold,
                color: MissionControlTheme.textMain,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              isAuthenticated
                  ? 'Add your first monitored location or sync your facility catalog to track active hazard alerts.'
                  : 'Sign in with Google or sync your catalog to load monitored facilities.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                  fontSize: 13, color: MissionControlTheme.textMuted),
            ),
            const SizedBox(height: 20),
            if (isAuthenticated)
              Wrap(
                spacing: 12,
                runSpacing: 10,
                alignment: WrapAlignment.center,
                children: [
                  ElevatedButton.icon(
                    key: const Key('empty_state_add_location_button'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: MissionControlTheme.accentBlue,
                      foregroundColor: AppThemeTokens.textWhite,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 20, vertical: 12),
                    ),
                    icon: const Icon(Icons.add_location_alt_outlined, size: 18),
                    label: const Text('Add Location'),
                    onPressed: () => _openLocationForm(),
                  ),
                  OutlinedButton.icon(
                    key: const Key('empty_state_sync_catalog_button'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: MissionControlTheme.safeGreen,
                      side: const BorderSide(
                          color: MissionControlTheme.safeGreen),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 18, vertical: 12),
                    ),
                    icon: _isSyncing
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: MissionControlTheme.safeGreen,
                            ),
                          )
                        : const Icon(Icons.sync, size: 18),
                    label: Text(
                        _isSyncing ? 'Syncing Catalog...' : 'Sync Catalog Now'),
                    onPressed: _isSyncing ? null : _syncCatalogNow,
                  ),
                ],
              )
            else ...[
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppThemeTokens.textWhite,
                  foregroundColor: AppThemeTokens.bgDark,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                ),
                icon: const Icon(Icons.login, size: 18),
                label: const Text('Sign In with Google'),
                onPressed: () => AuthService.instance.signInWithGoogle(),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                icon: _isSyncing
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.sync, size: 18),
                label: Text(_isSyncing ? 'Syncing Catalog...' : 'Sync Catalog'),
                onPressed: _isSyncing ? null : _syncCatalogNow,
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    _ensureDerivedIndex();
    final alertsByFacility = _cachedAlertsByFacility;
    final threatenedCount = _threatenedCount;

    final baseEntries =
        _threatenedOnly ? _threatenedSearchIndex : _sortedSearchIndex;
    final q = _searchQuery.trim().toLowerCase();
    final filtered = q.isEmpty
        ? baseEntries
        : baseEntries
            .where((entry) => entry.matchesNormalizedQuery(q))
            .toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text("FACILITY DIRECTORY"),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, size: 20),
            tooltip: 'Refresh',
            onPressed: _loadData,
          ),
          if (_isAuthenticated)
            IconButton(
              key: const Key('facility_list_add_button'),
              icon: const Icon(Icons.add, size: 22),
              tooltip: 'Add Location',
              onPressed: () => _openLocationForm(),
            ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
            child: TextField(
              key: const Key('facility_search_field'),
              controller: _searchController,
              onChanged: (val) => setState(() => _searchQuery = val),
              decoration: InputDecoration(
                hintText:
                    "Search facilities by name, state, county, or code...",
                prefixIcon: const Icon(Icons.search,
                    color: MissionControlTheme.textDim),
                suffixIcon: _searchQuery.isNotEmpty
                    ? IconButton(
                        key: const Key('facility_search_clear_button'),
                        icon: const Icon(Icons.close,
                            size: 18, color: MissionControlTheme.textMuted),
                        tooltip: 'Clear search',
                        onPressed: _clearSearch,
                      )
                    : null,
                filled: true,
                fillColor: MissionControlTheme.surfaceDark,
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  borderSide:
                      const BorderSide(color: MissionControlTheme.borderDark),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
                  borderSide:
                      const BorderSide(color: MissionControlTheme.borderDark),
                ),
              ),
            ),
          ),
          if (_facilities.isNotEmpty)
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 12),
                children: [
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      key: const Key('facility_filter_all'),
                      label: Text('All (${_facilities.length})'),
                      selected: !_threatenedOnly,
                      onSelected: (_) =>
                          setState(() => _threatenedOnly = false),
                      selectedColor: MissionControlTheme.accentBlue,
                      backgroundColor: MissionControlTheme.surfaceDark,
                      side: BorderSide(
                        color: !_threatenedOnly
                            ? MissionControlTheme.accentBlue
                            : MissionControlTheme.borderDark,
                      ),
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: !_threatenedOnly
                            ? AppThemeTokens.textWhite
                            : MissionControlTheme.textMuted,
                      ),
                      showCheckmark: false,
                    ),
                  ),
                  FilterChip(
                    key: const Key('facility_filter_threatened_only'),
                    label: Text('Threatened Only ($threatenedCount)'),
                    selected: _threatenedOnly,
                    onSelected: (selected) =>
                        setState(() => _threatenedOnly = selected),
                    selectedColor:
                        MissionControlTheme.alertRed.withValues(alpha: 0.25),
                    backgroundColor: MissionControlTheme.surfaceDark,
                    side: BorderSide(
                      color: _threatenedOnly || threatenedCount > 0
                          ? MissionControlTheme.alertRed
                          : MissionControlTheme.borderDark,
                    ),
                    labelStyle: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: _threatenedOnly || threatenedCount > 0
                          ? MissionControlTheme.alertRed
                          : MissionControlTheme.textMuted,
                    ),
                    showCheckmark: false,
                  ),
                ],
              ),
            ),
          const SizedBox(height: 4),
          if (!_isLoading &&
              _fetchResult != null &&
              (!_fetchResult!.isLive || _fetchResult!.hasDegradedFeeds))
            AlertSyncStatusBanner(
              result: _fetchResult!,
              onRetry: _loadData,
              onOpenSettings: widget.onOpenSettings,
              margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            ),
          Expanded(
            child: _isLoading
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: _loadData,
                    child: filtered.isEmpty
                        ? LayoutBuilder(
                            builder: (context, constraints) =>
                                SingleChildScrollView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              child: ConstrainedBox(
                                constraints: BoxConstraints(
                                    minHeight: constraints.maxHeight),
                                child: _facilities.isEmpty
                                    ? _buildEmptyFacilitiesState()
                                    : Center(
                                        child: Padding(
                                          padding: const EdgeInsets.all(24),
                                          child: Column(
                                            mainAxisAlignment:
                                                MainAxisAlignment.center,
                                            children: [
                                              Text(
                                                _threatenedOnly
                                                    ? "No threatened facilities match your filter."
                                                    : "No matching facilities found.",
                                                textAlign: TextAlign.center,
                                                style: const TextStyle(
                                                    color: MissionControlTheme
                                                        .textDim),
                                              ),
                                              if (_searchQuery
                                                      .trim()
                                                      .isNotEmpty ||
                                                  _threatenedOnly) ...[
                                                const SizedBox(height: 10),
                                                Wrap(
                                                  spacing: 8,
                                                  runSpacing: 6,
                                                  alignment:
                                                      WrapAlignment.center,
                                                  children: [
                                                    if (_searchQuery
                                                        .trim()
                                                        .isNotEmpty)
                                                      TextButton(
                                                        key: const Key(
                                                            'facility_empty_clear_search_button'),
                                                        onPressed: _clearSearch,
                                                        child: const Text(
                                                            'Clear Search'),
                                                      ),
                                                    if (_threatenedOnly)
                                                      TextButton(
                                                        key: const Key(
                                                            'facility_empty_show_all_button'),
                                                        onPressed:
                                                            _showAllFacilities,
                                                        child: const Text(
                                                            'Show All Facilities'),
                                                      ),
                                                  ],
                                                ),
                                              ],
                                            ],
                                          ),
                                        ),
                                      ),
                              ),
                            ),
                          )
                        : ListView.builder(
                            physics: const AlwaysScrollableScrollPhysics(),
                            itemCount: filtered.length,
                            itemBuilder: (context, index) {
                              final f = filtered[index].facility;
                              final activeAlerts = alertsByFacility[f.id] ??
                                  const <HazardAlert>[];
                              final hasThreat = activeAlerts.isNotEmpty;
                              final Color dotColor = hasThreat
                                  ? severityColor(activeAlerts.first.severity)
                                  : (_isFullyHealthy
                                      ? MissionControlTheme.safeGreen
                                      : MissionControlTheme.alertAmber);

                              return Card(
                                margin: const EdgeInsets.symmetric(
                                    horizontal: 12, vertical: 5),
                                child: ListTile(
                                  leading: Container(
                                    width: 10,
                                    height: 10,
                                    decoration: BoxDecoration(
                                      color: hasThreat
                                          ? dotColor
                                          : (_isFullyHealthy
                                              ? MissionControlTheme.safeGreen
                                              : MissionControlTheme.alertAmber),
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  title: Text(
                                    f.name,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                        fontSize: 14),
                                  ),
                                  subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        "${f.state} ${f.county != null ? '• ${f.county}' : ''} (${f.lat.toStringAsFixed(2)}, ${f.lon.toStringAsFixed(2)})",
                                        style: const TextStyle(
                                            fontSize: 12,
                                            color:
                                                MissionControlTheme.textMuted),
                                      ),
                                      if (f.zoneCodesWarning != null)
                                        Text(
                                          '⚠ ${f.zoneCodesWarning}',
                                          style: const TextStyle(
                                              fontSize: 12,
                                              color: MissionControlTheme
                                                  .alertAmber),
                                        ),
                                    ],
                                  ),
                                  trailing: hasThreat
                                      ? Container(
                                          padding: const EdgeInsets.symmetric(
                                              horizontal: 8, vertical: 4),
                                          decoration: BoxDecoration(
                                            color:
                                                dotColor.withValues(alpha: 0.2),
                                            borderRadius: BorderRadius.circular(
                                                AppThemeTokens.radiusSm),
                                            border: Border.all(color: dotColor),
                                          ),
                                          child: Text(
                                            "${activeAlerts.length} ALERT${activeAlerts.length > 1 ? 'S' : ''}",
                                            style: TextStyle(
                                              fontSize:
                                                  AppThemeTokens.fontSizeXs,
                                              fontWeight: FontWeight.bold,
                                              color: dotColor,
                                            ),
                                          ),
                                        )
                                      : Icon(
                                          _isFullyHealthy
                                              ? Icons.check_circle_outline
                                              : Icons.help_outline,
                                          color: _isFullyHealthy
                                              ? MissionControlTheme.safeGreen
                                              : MissionControlTheme.alertAmber,
                                          size: 20,
                                        ),
                                  onTap: () {
                                    showFacilityDetailSheet(
                                      context: context,
                                      facility: f,
                                      alerts: activeAlerts,
                                      allFacilities: _facilities,
                                      isLiveSync: _isFullyHealthy,
                                      onViewOnMap: widget.onViewFacilityOnMap !=
                                              null
                                          ? () => widget.onViewFacilityOnMap!(f)
                                          : null,
                                      onEdit: () => _openLocationForm(
                                          existingFacility: f),
                                      onDelete: () => _deleteFacility(f),
                                      onViewAlertOnMap: widget.onViewAlertOnMap,
                                      onViewFacilityOnMap:
                                          widget.onViewFacilityOnMap,
                                    );
                                  },
                                ),
                              );
                            },
                          ),
                  ),
          ),
        ],
      ),
    );
  }
}
