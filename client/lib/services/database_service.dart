// client/lib/services/database_service.dart
// Offline SQLite storage engine supporting mobile (sqflite) and desktop (sqflite_common_ffi).

import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import '../models/facility.dart';
import '../models/alert.dart';
import '../models/catalog.dart';
import '../models/group.dart';
import 'json_compute_workers.dart';

class DatabaseService {
  static final DatabaseService instance = DatabaseService._internal();
  Database? _db;

  // Ephemeral in-memory fallback for Web targets (sqflite / sqflite_common_ffi
  // target mobile and desktop runtimes rather than browser IndexedDB/WASM).
  final List<Facility> _webFacilities = [];
  final List<FacilityGroup> _webGroups = [];
  final List<HazardAlert> _webAlerts = [];
  final Map<String, String> _webMeta = {};

  DatabaseService._internal();

  @visibleForTesting
  Future<void> setDatabaseForTesting(Database? db,
      {bool createSchema = true}) async {
    _db = db;
    if (db != null && createSchema) {
      await _createSchema(db);
    }
  }

  Future<Database> get database async {
    if (kIsWeb) {
      throw UnsupportedError(
          'SQLite persistence is unavailable on Web; using in-memory session storage.');
    }
    if (_db != null) return _db!;
    _db = await _initDatabase();
    return _db!;
  }

  Future<Database> _initDatabase() async {
    // Desktop platform support (Windows, Linux, macOS)
    if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
      sqfliteFfiInit();
      databaseFactory = databaseFactoryFfi;
    }

    final docDir = await getApplicationDocumentsDirectory();
    final dbPath = p.join(docDir.path, 'region_alerts_v2.db');

    return await openDatabase(
      dbPath,
      version: 6,
      onConfigure: (db) async {
        await db.execute('PRAGMA journal_mode = WAL;');
        await db.execute('PRAGMA synchronous = NORMAL;');
      },
      onCreate: (db, version) async {
        await _createSchema(db);
      },
      onUpgrade: (db, oldVersion, newVersion) async {
        await migrateSchema(db, oldVersion, newVersion);
      },
    );
  }

  @visibleForTesting
  Future<void> migrateSchema(
      Database db, int oldVersion, int newVersion) async {
    if (oldVersion < 3) {
      await db.execute('DROP TABLE IF EXISTS facilities');
      await db.execute('DROP TABLE IF EXISTS facility_groups');
      await db.execute('DROP TABLE IF EXISTS cached_alerts');
      await db.execute('DROP TABLE IF EXISTS sync_meta');
      await _createSchema(db);
      return;
    }
    if (oldVersion < 4) {
      final columns = await db.rawQuery('PRAGMA table_info(cached_alerts)');
      final existingNames = columns.map((c) => c['name']?.toString()).toSet();
      if (!existingNames.contains('feedStale')) {
        await db.execute(
            'ALTER TABLE cached_alerts ADD COLUMN feedStale INTEGER DEFAULT 0');
      }
      if (!existingNames.contains('feedUnreachableMins')) {
        await db.execute(
            'ALTER TABLE cached_alerts ADD COLUMN feedUnreachableMins INTEGER');
      }
    }
    if (oldVersion < 5) {
      final columns = await db.rawQuery('PRAGMA table_info(cached_alerts)');
      final existingNames = columns.map((c) => c['name']?.toString()).toSet();
      if (!existingNames.contains('telemetry')) {
        await db.execute('ALTER TABLE cached_alerts ADD COLUMN telemetry TEXT');
      }
      if (!existingNames.contains('isBasinWide')) {
        await db.execute(
            'ALTER TABLE cached_alerts ADD COLUMN isBasinWide INTEGER DEFAULT 0');
      }
    }
    if (oldVersion < 6) {
      final columns = await db.rawQuery('PRAGMA table_info(facilities)');
      final existingNames = columns.map((c) => c['name']?.toString()).toSet();
      if (existingNames.isNotEmpty &&
          !existingNames.contains('zone_codes_status')) {
        await db.execute(
            'ALTER TABLE facilities ADD COLUMN zone_codes_status TEXT');
      }
    }
  }

  Future<void> _createSchema(Database db) async {
    await db.execute('''
      CREATE TABLE facilities (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        code TEXT,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        state TEXT NOT NULL,
        county TEXT,
        address TEXT,
        city TEXT,
        zip TEXT,
        wfo TEXT,
        county_fips TEXT,
        zone_ugc TEXT,
        fire_zone TEXT,
        radar_station TEXT,
        imported_at TEXT,
        zone_codes_status TEXT,
        groupIds TEXT
      )
    ''');
    await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_facilities_state ON facilities(state)');
    await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_facilities_county ON facilities(county)');

    await db.execute('''
      CREATE TABLE facility_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parentId TEXT,
        facilityIds TEXT
      )
    ''');

    await db.execute('''
      CREATE TABLE cached_alerts (
        id TEXT PRIMARY KEY,
        event TEXT NOT NULL,
        headline TEXT,
        description TEXT,
        instruction TEXT,
        severity TEXT NOT NULL,
        urgency TEXT,
        certainty TEXT,
        areaDesc TEXT,
        effective TEXT NOT NULL,
        expires TEXT NOT NULL,
        affectedFacilityIds TEXT,
        sourceFeed TEXT,
        geometry TEXT,
        telemetry TEXT,
        isBasinWide INTEGER DEFAULT 0,
        feedStale INTEGER DEFAULT 0,
        feedUnreachableMins INTEGER
      )
    ''');
    await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_alerts_severity ON cached_alerts(severity)');
    await db.execute(
        'CREATE INDEX IF NOT EXISTS idx_alerts_expires ON cached_alerts(expires)');

    await db.execute('''
      CREATE TABLE sync_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    ''');
  }

  // --- CATALOG SYNC (High-performance SQLite batch operations for 10,000+ facilities) ---
  Future<void> saveCatalog(
    MissionCatalog catalog, {
    List<Map<String, dynamic>>? facilityRows,
    List<Map<String, dynamic>>? groupRows,
  }) async {
    if (kIsWeb) {
      _webFacilities
        ..clear()
        ..addAll(catalog.facilities)
        ..sort((a, b) => a.name.compareTo(b.name));
      _webGroups
        ..clear()
        ..addAll(catalog.groups)
        ..sort((a, b) => a.name.compareTo(b.name));
      _webMeta['catalog_version'] = catalog.version.toString();
      _webMeta['last_sync_time'] = DateTime.now().toIso8601String();
      return;
    }
    final rowsToInsert = facilityRows ??
        catalog.facilities.map((f) => f.toMap()).toList(growable: false);
    final groupRowsToInsert = groupRows ??
        catalog.groups.map((g) => g.toMap()).toList(growable: false);
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('facilities');
      const chunkSize = 500;
      for (var i = 0; i < rowsToInsert.length; i += chunkSize) {
        final end = (i + chunkSize < rowsToInsert.length)
            ? i + chunkSize
            : rowsToInsert.length;
        final facBatch = txn.batch();
        for (var j = i; j < end; j++) {
          facBatch.insert('facilities', rowsToInsert[j],
              conflictAlgorithm: ConflictAlgorithm.replace);
        }
        await facBatch.commit(noResult: true);
      }

      await txn.delete('facility_groups');
      final groupBatch = txn.batch();
      for (final row in groupRowsToInsert) {
        groupBatch.insert('facility_groups', row,
            conflictAlgorithm: ConflictAlgorithm.replace);
      }
      await groupBatch.commit(noResult: true);

      await txn.insert(
        'sync_meta',
        {'key': 'catalog_version', 'value': catalog.version.toString()},
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await txn.insert(
        'sync_meta',
        {'key': 'last_sync_time', 'value': DateTime.now().toIso8601String()},
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
    });
  }

  @visibleForTesting
  static Future<List<Facility>> Function()? getFacilitiesOverride;

  @visibleForTesting
  static Future<Map<String, Facility>> Function(Set<String> ids)?
      getFacilitiesByIdsOverride;

  @visibleForTesting
  static Future<List<FacilityGroup>> Function()? getGroupsOverride;

  // --- READ FACILITIES & GROUPS ---
  Future<List<Facility>> getFacilities() async {
    if (getFacilitiesOverride != null) {
      return await getFacilitiesOverride!();
    }
    if (kIsWeb) {
      return List<Facility>.from(_webFacilities);
    }
    final db = await database;
    final rows = await db.query('facilities', orderBy: 'name ASC');
    return rows.map((r) => Facility.fromMap(r)).toList();
  }

  Future<Map<String, Facility>> getFacilitiesByIds(Set<String> ids) async {
    final nonEmptyIds = ids.where((id) => id.isNotEmpty).toSet();
    if (nonEmptyIds.isEmpty) {
      return <String, Facility>{};
    }
    if (getFacilitiesByIdsOverride != null) {
      return await getFacilitiesByIdsOverride!(nonEmptyIds);
    }
    if (getFacilitiesOverride != null) {
      final all = await getFacilitiesOverride!();
      final result = <String, Facility>{};
      for (final f in all) {
        if (nonEmptyIds.contains(f.id)) {
          result[f.id] = f;
        }
      }
      return result;
    }
    if (kIsWeb) {
      final result = <String, Facility>{};
      for (final f in _webFacilities) {
        if (nonEmptyIds.contains(f.id)) {
          result[f.id] = f;
        }
      }
      return result;
    }
    final db = await database;
    final idList = nonEmptyIds.toList(growable: false);
    final result = <String, Facility>{};
    const chunkSize = 500;
    for (var i = 0; i < idList.length; i += chunkSize) {
      final end =
          (i + chunkSize < idList.length) ? i + chunkSize : idList.length;
      final chunk = idList.sublist(i, end);
      final placeholders = List<String>.filled(chunk.length, '?').join(',');
      final rows = await db.query(
        'facilities',
        where: 'id IN ($placeholders)',
        whereArgs: chunk,
      );
      for (final row in rows) {
        final fac = Facility.fromMap(row);
        result[fac.id] = fac;
      }
    }
    return result;
  }

  Future<List<FacilityGroup>> getGroups() async {
    if (getGroupsOverride != null) {
      return await getGroupsOverride!();
    }
    if (kIsWeb) {
      return List<FacilityGroup>.from(_webGroups);
    }
    final db = await database;
    final rows = await db.query('facility_groups', orderBy: 'name ASC');
    return rows.map((r) => FacilityGroup.fromMap(r)).toList();
  }

  // --- ALERTS CACHING ---
  Future<void> saveAlerts(List<HazardAlert> alerts) async {
    if (kIsWeb) {
      _webAlerts
        ..clear()
        ..addAll(alerts)
        ..sort((a, b) => b.effective.compareTo(a.effective));
      _webMeta['alerts_last_fetch'] = DateTime.now().toIso8601String();
      return;
    }
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('cached_alerts');
      final alertBatch = txn.batch();
      for (final alert in alerts) {
        alertBatch.insert('cached_alerts', alert.toMap(),
            conflictAlgorithm: ConflictAlgorithm.replace);
      }
      await alertBatch.commit(noResult: true);

      await txn.insert(
        'sync_meta',
        {'key': 'alerts_last_fetch', 'value': DateTime.now().toIso8601String()},
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
    });
  }

  Future<List<HazardAlert>> getCachedAlerts({
    DateTime? now,
    bool includeExpired = false,
  }) async {
    final referenceTime = now ?? DateTime.now();
    if (kIsWeb) {
      final alerts = List<HazardAlert>.from(_webAlerts);
      if (includeExpired) return alerts;
      return alerts.where((a) => !a.isExpiredAt(referenceTime)).toList();
    }
    final db = await database;
    final rows = await db.query('cached_alerts', orderBy: 'effective DESC');
    if (rows.isEmpty) return <HazardAlert>[];
    final sendableRows = rows
        .map((row) => Map<String, dynamic>.from(row))
        .toList(growable: false);
    return await compute(
      decodeCachedAlertRows,
      CachedAlertsWorkRequest(
        rows: sendableRows,
        referenceTime: referenceTime,
        includeExpired: includeExpired,
      ),
    );
  }

  Future<HazardAlert?> getCachedAlertById(String id) async {
    if (id.isEmpty) return null;
    if (kIsWeb) {
      for (final alert in _webAlerts) {
        if (alert.id == id) return alert;
      }
      return null;
    }
    final db = await database;
    final rows = await db.query(
      'cached_alerts',
      where: 'id = ?',
      whereArgs: [id],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    return HazardAlert.fromMap(rows.first);
  }

  Future<void> clearCachedAlerts() async {
    if (kIsWeb) {
      _webAlerts.clear();
      _webMeta.remove('alerts_last_fetch');
      return;
    }
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('cached_alerts');
      await txn.delete('sync_meta',
          where: 'key = ?', whereArgs: ['alerts_last_fetch']);
    });
  }

  Future<void> saveRecentResolutions(List<AlertResolution> resolutions) async {
    final encoded = jsonEncode(resolutions.map((r) => r.toJson()).toList());
    if (kIsWeb) {
      _webMeta['recent_resolutions'] = encoded;
      return;
    }
    final db = await database;
    await db.insert(
      'sync_meta',
      {'key': 'recent_resolutions', 'value': encoded},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<AlertResolution>> getCachedRecentResolutions() async {
    final raw = await getMetaValue('recent_resolutions');
    if (raw == null || raw.isEmpty) return const [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        return decoded
            .whereType<Map>()
            .map((e) => AlertResolution.fromJson(Map<String, dynamic>.from(e)))
            .toList();
      }
    } catch (_) {}
    return const [];
  }

  // --- METADATA ---
  Future<String?> getMetaValue(String key) async {
    if (kIsWeb) {
      return _webMeta[key];
    }
    final db = await database;
    final rows = await db.query('sync_meta',
        where: 'key = ?', whereArgs: [key], limit: 1);
    if (rows.isNotEmpty) return rows.first['value']?.toString();
    return null;
  }

  Future<int> getFacilityCount() async {
    if (kIsWeb) {
      return _webFacilities.length;
    }
    final db = await database;
    final result = Sqflite.firstIntValue(
        await db.rawQuery('SELECT COUNT(*) FROM facilities'));
    return result ?? 0;
  }
}
