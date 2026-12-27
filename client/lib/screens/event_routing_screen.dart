// client/lib/screens/event_routing_screen.dart
// Per-category default tiers and per-event overrides across all hazard feeds.

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import '../design_tokens.g.dart';
import '../models/alert_tier.dart';
import '../services/alert_profile_service.dart';
import '../services/notification_service.dart';
import '../services/settings_store.dart';
import '../widgets/stitch_settings_components.dart';
import '../widgets/sync_status_banner.dart';
import '../theme.dart';

enum _ResetScope { routingOnly, entireProfile }

class _FilteredCategoryEntry {
  final EventCategorySpec category;
  final AlertTierKey categoryTier;
  final List<EventOverrideSpec> matchingEvents;

  const _FilteredCategoryEntry({
    required this.category,
    required this.categoryTier,
    required this.matchingEvents,
  });
}

class EventRoutingScreen extends StatefulWidget {
  const EventRoutingScreen({super.key});

  @override
  State<EventRoutingScreen> createState() => _EventRoutingScreenState();
}

class _EventRoutingScreenState extends State<EventRoutingScreen> {
  final TextEditingController _searchController = TextEditingController();
  String _search = '';
  String _filter = 'all'; // all | critical | urgent | overridden | off

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _clearFilters() {
    _searchController.clear();
    setState(() {
      _search = '';
      _filter = 'all';
    });
  }

  bool _matchesFilterTier(AlertTierKey tier, bool isOverridden) {
    switch (_filter) {
      case 'critical':
        return tier == AlertTierKey.critical;
      case 'urgent':
        return tier == AlertTierKey.urgent;
      case 'off':
        return tier == AlertTierKey.off;
      case 'overridden':
        return isOverridden;
      default:
        return true;
    }
  }

  Future<void> _confirmAndReset() async {
    final choice = await showDialog<_ResetScope>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: MissionControlTheme.surfaceCard,
        title: const Text('Reset Alert Settings?'),
        content: const Text(
          'Choose whether to reset only per-event routing overrides (keeping your custom tier sounds, volumes, and DND settings) or reset your entire alert profile to defaults.',
          style: TextStyle(fontSize: 13, color: MissionControlTheme.textMuted),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, _ResetScope.entireProfile),
            style: TextButton.styleFrom(
                foregroundColor: MissionControlTheme.alertRed),
            child: const Text('Reset Entire Profile'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, _ResetScope.routingOnly),
            child: const Text('Reset Routing Only'),
          ),
        ],
      ),
    );

    if (choice == null || !mounted) return;

    final previousProfile = AlertProfileService.instance.profile.copyWith();
    final isFullReset = choice == _ResetScope.entireProfile;
    final bool synced;
    if (isFullReset) {
      synced = await AlertProfileService.instance.resetToDefaults();
      await NotificationService.instance
          .syncAndroidChannels(AlertProfileService.instance.profile);
    } else {
      synced = await AlertProfileService.instance.resetRoutingOnly();
    }

    if (!mounted) return;
    if (!synced) {
      _notifyIfSyncFailed(false);
      return;
    }

    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        backgroundColor: MissionControlTheme.surfaceCard,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 6),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppThemeTokens.radiusLg),
          side: const BorderSide(color: MissionControlTheme.borderDark),
        ),
        content: Text(
          isFullReset
              ? 'Entire alert profile reset to defaults'
              : 'Routing reset to defaults (tier sounds kept)',
          style: const TextStyle(
              color: MissionControlTheme.textMain, fontSize: 13),
        ),
        action: SnackBarAction(
          label: 'UNDO',
          textColor: MissionControlTheme.accentBlue,
          onPressed: () async {
            final restored = await AlertProfileService.instance
                .updateProfile(previousProfile);
            if (isFullReset) {
              await NotificationService.instance
                  .syncAndroidChannels(previousProfile);
            }
            if (!restored && mounted) {
              _notifyIfSyncFailed(false);
            }
          },
        ),
      ),
    );
  }

  void _notifyIfSyncFailed(bool synced) {
    if (!synced && mounted) {
      showProfileSyncFailureSnackBar(
        context,
        onRetry: () => AlertProfileService.instance
            .updateProfile(AlertProfileService.instance.profile),
      );
    }
  }

  Future<void> _updateCategoryDefault(
      String categoryId, AlertTierKey tierKey) async {
    final synced = await AlertProfileService.instance
        .updateCategoryDefault(categoryId, tierKey);
    _notifyIfSyncFailed(synced);
  }

  Future<void> _setEventOverride(String eventKey, AlertTierKey? tierKey) async {
    final synced =
        await AlertProfileService.instance.setEventOverride(eventKey, tierKey);
    _notifyIfSyncFailed(synced);
  }

  Future<void> _pickTierSheet({
    required String title,
    required AlertTierKey? current,
    required bool allowInherit,
    required ValueChanged<AlertTierKey?> onSelect,
  }) async {
    await showStitchTierPickerSheet(
      context: context,
      title: title,
      current: current,
      allowInherit: allowInherit,
      onSelect: onSelect,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('PER-EVENT ALERT ROUTING'),
        actions: [
          TextButton(
            onPressed: _confirmAndReset,
            child: const Text('Reset'),
          ),
        ],
      ),
      body: ValueListenableBuilder<MobileAlertProfile>(
        valueListenable: AlertProfileService.instance.profileNotifier,
        builder: (context, profile, _) {
          final q = _search.trim().toLowerCase();
          final isFiltering = q.isNotEmpty || _filter != 'all';
          final entries = <_FilteredCategoryEntry>[];
          var totalEventsInMatchedCategories = 0;
          var totalMatchingChildEvents = 0;

          for (final cat in EventRoutingCatalog.categories) {
            final catTier =
                profile.categoryDefaults[cat.id] ?? AlertTierKey.standard;
            final catMatchesQuery =
                q.isEmpty || cat.label.toLowerCase().contains(q);

            if (cat.events.isEmpty) {
              if (catMatchesQuery && _matchesFilterTier(catTier, false)) {
                entries.add(_FilteredCategoryEntry(
                  category: cat,
                  categoryTier: catTier,
                  matchingEvents: const [],
                ));
              }
              continue;
            }

            final matchingEvents = cat.events.where((ev) {
              final matchesEventQuery =
                  catMatchesQuery || ev.label.toLowerCase().contains(q);
              if (!matchesEventQuery) return false;
              final effectiveTier = profile.eventOverrides[ev.key] ?? catTier;
              final isOverridden = profile.eventOverrides.containsKey(ev.key);
              return _matchesFilterTier(effectiveTier, isOverridden);
            }).toList();

            if (matchingEvents.isNotEmpty) {
              totalEventsInMatchedCategories += cat.events.length;
              totalMatchingChildEvents += matchingEvents.length;
              entries.add(_FilteredCategoryEntry(
                category: cat,
                categoryTier: catTier,
                matchingEvents: matchingEvents,
              ));
            }
          }

          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
                child: TextField(
                  controller: _searchController,
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _search.isNotEmpty
                        ? IconButton(
                            tooltip: 'Clear search',
                            icon: const Icon(Icons.close, size: 18),
                            onPressed: () {
                              _searchController.clear();
                              setState(() => _search = '');
                            },
                          )
                        : null,
                    hintText:
                        'Search hazard categories or events (e.g. Tornado, SPC)...',
                    isDense: true,
                    filled: true,
                    fillColor: MissionControlTheme.surfaceDark,
                    border: const OutlineInputBorder(),
                  ),
                  onChanged: (v) => setState(() => _search = v),
                ),
              ),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                child: Row(
                  children: [
                    for (final entry in const [
                      ('all', 'All'),
                      ('critical', 'Critical'),
                      ('urgent', 'Urgent'),
                      ('overridden', 'Overridden'),
                      ('off', 'Off'),
                    ])
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(entry.$2,
                              style: const TextStyle(fontSize: 12)),
                          selected: _filter == entry.$1,
                          onSelected: (_) => setState(() => _filter = entry.$1),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: entries.isEmpty
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.search_off,
                                size: 44,
                                color: MissionControlTheme.textDim,
                              ),
                              const SizedBox(height: 12),
                              const Text(
                                'No matching alert events',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.bold,
                                  color: MissionControlTheme.textMain,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                q.isNotEmpty
                                    ? 'No categories or events match "${_search.trim()}" with the active filter.'
                                    : 'No categories or events match the selected filter.',
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: MissionControlTheme.textDim,
                                ),
                              ),
                              const SizedBox(height: 16),
                              OutlinedButton.icon(
                                onPressed: _clearFilters,
                                icon:
                                    const Icon(Icons.filter_alt_off, size: 16),
                                label: const Text('Clear Filters'),
                              ),
                            ],
                          ),
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.all(12),
                        itemCount: entries.length +
                            (q.isNotEmpty && totalEventsInMatchedCategories > 0
                                ? 1
                                : 0),
                        itemBuilder: (context, idx) {
                          if (idx == entries.length) {
                            return Padding(
                              padding:
                                  const EdgeInsets.only(top: 6, bottom: 20),
                              child: Text(
                                "Showing $totalMatchingChildEvents of $totalEventsInMatchedCategories events matching '${_search.trim()}'",
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: MissionControlTheme.textDim,
                                ),
                              ),
                            );
                          }
                          final entry = entries[idx];
                          final cat = entry.category;
                          final catTier = entry.categoryTier;
                          final visibleEvents = entry.matchingEvents;
                          final catalog =
                              SettingsStore.instance.feedCatalogNotifier.value;
                          final catGuide = catalog.feedGuide(cat.id);
                          return Card(
                            color: MissionControlTheme.surfaceCardStitch,
                            margin: const EdgeInsets.only(bottom: 8),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                  AppThemeTokens.radiusXl),
                              side: const BorderSide(
                                  color: MissionControlTheme.borderHairline),
                            ),
                            child: cat.events.isEmpty
                                ? ListTile(
                                    title: Row(
                                      children: [
                                        Flexible(
                                          child: Text(cat.label,
                                              style: const TextStyle(
                                                  fontWeight: FontWeight.bold,
                                                  fontSize: 13)),
                                        ),
                                        const SizedBox(width: 4),
                                        StitchHelpButton(
                                          title:
                                              catGuide?.plainLabel.isNotEmpty ==
                                                      true
                                                  ? catGuide!.plainLabel
                                                  : cat.label,
                                          description: catGuide?.description
                                                      .isNotEmpty ==
                                                  true
                                              ? catGuide!.description
                                              : cat.subtitle,
                                          helpText: catGuide?.helpText,
                                        ),
                                      ],
                                    ),
                                    subtitle: Text(cat.subtitle,
                                        style: const TextStyle(
                                            fontSize: AppThemeTokens.fontSizeXs,
                                            color:
                                                MissionControlTheme.textDim)),
                                    trailing: _tierPill(catTier, () {
                                      _pickTierSheet(
                                        title: '${cat.label} — Default Tier',
                                        current: catTier,
                                        allowInherit: false,
                                        onSelect: (t) {
                                          if (t != null) {
                                            _updateCategoryDefault(cat.id, t);
                                          }
                                        },
                                      );
                                    }),
                                  )
                                : ExpansionTile(
                                    key: ValueKey(
                                        '${cat.id}_expanded_$isFiltering'),
                                    initiallyExpanded: isFiltering,
                                    shape: const Border(),
                                    collapsedShape: const Border(),
                                    title: Row(
                                      children: [
                                        Flexible(
                                          child: Text(cat.label,
                                              style: const TextStyle(
                                                  fontWeight: FontWeight.bold,
                                                  fontSize: 13)),
                                        ),
                                        const SizedBox(width: 4),
                                        StitchHelpButton(
                                          title:
                                              catGuide?.plainLabel.isNotEmpty ==
                                                      true
                                                  ? catGuide!.plainLabel
                                                  : cat.label,
                                          description: catGuide?.description
                                                      .isNotEmpty ==
                                                  true
                                              ? catGuide!.description
                                              : cat.subtitle,
                                          helpText: catGuide?.helpText,
                                        ),
                                      ],
                                    ),
                                    subtitle: Text(
                                      isFiltering
                                          ? '${visibleEvents.length} matching ${visibleEvents.length == 1 ? 'event' : 'events'}'
                                          : cat.subtitle,
                                      style: const TextStyle(
                                          fontSize: AppThemeTokens.fontSizeXs,
                                          color: MissionControlTheme.textDim),
                                    ),
                                    trailing: _tierPill(catTier, () {
                                      _pickTierSheet(
                                        title:
                                            '${cat.label} — Category Default',
                                        current: catTier,
                                        allowInherit: false,
                                        onSelect: (t) {
                                          if (t != null) {
                                            _updateCategoryDefault(cat.id, t);
                                          }
                                        },
                                      );
                                    }),
                                    children: [
                                      for (final ev in visibleEvents)
                                        Builder(
                                          builder: (_) {
                                            final evGuide =
                                                catalog.eventGuide(ev.key);
                                            return ListTile(
                                              dense: true,
                                              contentPadding:
                                                  const EdgeInsets.symmetric(
                                                      horizontal: 20),
                                              title: Row(
                                                children: [
                                                  Flexible(
                                                    child: Text(ev.label,
                                                        style: const TextStyle(
                                                            fontSize: 13)),
                                                  ),
                                                  const SizedBox(width: 4),
                                                  StitchHelpButton(
                                                    title: evGuide?.plainLabel
                                                                .isNotEmpty ==
                                                            true
                                                        ? evGuide!.plainLabel
                                                        : ev.label,
                                                    description: evGuide
                                                                ?.description
                                                                .isNotEmpty ==
                                                            true
                                                        ? evGuide!.description
                                                        : 'Controls the alert level for ${ev.label} notices at your tracked locations.',
                                                    helpText: evGuide?.helpText,
                                                  ),
                                                ],
                                              ),
                                              subtitle: Text(
                                                profile.eventOverrides
                                                        .containsKey(ev.key)
                                                    ? 'Custom override'
                                                    : 'Inherits ${catTier.displayName}',
                                                style: const TextStyle(
                                                    fontSize: AppThemeTokens
                                                        .fontSizeXs,
                                                    color: MissionControlTheme
                                                        .textDim),
                                              ),
                                              trailing: _tierPill(
                                                profile.eventOverrides[
                                                        ev.key] ??
                                                    catTier,
                                                () {
                                                  _pickTierSheet(
                                                    title: ev.label,
                                                    current: profile
                                                        .eventOverrides[ev.key],
                                                    allowInherit: true,
                                                    onSelect: (t) =>
                                                        _setEventOverride(
                                                            ev.key, t),
                                                  );
                                                },
                                                isOverride: profile
                                                    .eventOverrides
                                                    .containsKey(ev.key),
                                              ),
                                            );
                                          },
                                        ),
                                    ],
                                  ),
                          );
                        },
                      ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _tierPill(AlertTierKey key, VoidCallback onTap,
      {bool isOverride = false}) {
    return StitchSeverityPickerPill(
      tier: key,
      onTap: onTap,
      compact: true,
      customLabel: key.displayName.toUpperCase(),
    );
  }
}
